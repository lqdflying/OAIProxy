import * as assert from "assert";
import {
	checkProviderUsage,
	buildAnthropicAnalyticsCostEndpoint,
	buildAnthropicCostReportEndpoint,
	buildFireworksBillingUsageEndpoint,
	buildKimiBalanceEndpoint,
	buildLiteLLMKeyInfoEndpoint,
	buildStepFunUsageEndpoint,
	buildTokenRouterWalletEndpoint,
	formatDuration,
	getProviderUsageAdapter,
	getProviderUsageSecretKey,
	getProviderUsageUnsupportedReason,
	isAzureFoundryProvider,
	isOpenAICompatibleProvider,
	isTokenRouterProvider,
	parseAnthropicAnalyticsCost,
	parseAnthropicCostReport,
	parseDeepSeekBalance,
	parseFireworksAccounts,
	parseFireworksBillingUsage,
	parseKimiBalance,
	parseMiniMaxTokenPlan,
	parseLiteLLMKeyInfo,
	parseOpenAICosts,
	parseOpenAICodexUsage,
	parseStepFunPlanUsage,
	parseXaiGrokUsage,
	parseTokenRouterWallet,
	providerRequiresUsageApiKey,
	OPENAI_CODEX_USAGE_ENDPOINT,
	XAI_GROK_BILLING_ENDPOINT,
} from "../providerUsage";

suite("providerUsage", () => {
	test("parses OpenAI Codex quota windows and credits", () => {
		const result = parseOpenAICodexUsage({
			plan_type: "plus",
			rate_limit: {
				primary_window: { limit_window_seconds: 10800, used_percent: 12.5, reset_at: 1730505600 },
				secondary_window: { limit_window_seconds: 604800, used_percent: 40, reset_at: 1731000000 },
			},
			credits: { balance: "3.5" },
		});
		assert.match(result.summary, /Primary 3h: 12.5% used/);
		assert.deepStrictEqual(result.details.slice(0, 2), [
			"Source: OpenAI Codex OAuth quota compatibility endpoint.",
			"Plan: plus",
		]);
		assert.match(result.details.join("\n"), /Credits balance: 3.5/);
	});

	test("checks OpenAI Codex quota with OAuth headers", async () => {
		const originalFetch = globalThis.fetch;
		let request: { url: string; headers: Record<string, string> } | undefined;
		globalThis.fetch = (async (input, init) => {
			request = { url: String(input), headers: (init?.headers ?? {}) as Record<string, string> };
			return new Response(JSON.stringify({ rate_limit: { primary_window: { used_percent: 1 } } }), { status: 200 });
		}) as typeof fetch;
		try {
			assert.strictEqual(getProviderUsageAdapter("openai-oauth", "https://chatgpt.com/backend-api/codex"), "openai-codex");
			assert.strictEqual(getProviderUsageAdapter("openai", "https://chatgpt.com/backend-api/codex"), "openai-codex");
			const result = await checkProviderUsage({
				provider: "openai",
				baseUrl: "https://chatgpt.com/backend-api/codex",
				apiKey: "oauth-token",
				accountId: "acct-test",
			});
			assert.strictEqual(result.adapter, "openai-codex");
			assert.strictEqual(request?.url, OPENAI_CODEX_USAGE_ENDPOINT);
			assert.deepStrictEqual(request?.headers, {
				Accept: "application/json",
				Authorization: "Bearer oauth-token",
				"Content-Type": "application/json",
				originator: "codex_cli_rs",
				version: "oaiproxy",
				"User-Agent": "oaiproxy",
				"ChatGPT-Account-Id": "acct-test",
			});
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("reports a re-login message when Codex quota rejects OAuth", async () => {
		const originalFetch = globalThis.fetch;
		globalThis.fetch = (async () => new Response("expired", { status: 401, statusText: "Unauthorized" })) as typeof fetch;
		try {
			await assert.rejects(
				checkProviderUsage({
					provider: "openai",
					baseUrl: "https://chatgpt.com/backend-api/codex",
					apiKey: "expired-token",
				}),
				/OpenAI Codex OAuth session expired/
			);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("parses DeepSeek balance response", () => {
		const result = parseDeepSeekBalance({
			is_available: true,
			balance_infos: [
				{
					currency: "USD",
					total_balance: "12.34",
					granted_balance: "2.34",
					topped_up_balance: "10.00",
				},
			],
		});

		assert.strictEqual(result.summary, "USD 12.34 available (grant 2.34, top-up 10.00) - available for API calls");
		assert.deepStrictEqual(result.details, [
			"Available for API calls: yes",
			"USD: total 12.34, grant 2.34, top-up 10.00",
		]);
	});

	test("parses Kimi balance response", () => {
		const result = parseKimiBalance({
			code: 0,
			data: {
				available_balance: 49.58894,
				voucher_balance: 46.58893,
				cash_balance: 3.00001,
			},
			scode: "0x0",
			status: true,
		});

		assert.strictEqual(result.summary, "49.58894 available (cash 3.00001, voucher 46.58893)");
		assert.deepStrictEqual(result.details, [
			"Available balance: 49.58894",
			"Cash balance: 3.00001",
			"Voucher balance: 46.58893",
		]);
	});

	test("routes China Moonshot balance checks to the .cn endpoint", async () => {
		const originalFetch = globalThis.fetch;
		let requestUrl = "";
		globalThis.fetch = (async (input) => {
			requestUrl = String(input);
			return new Response(
				JSON.stringify({
					code: 0,
					data: { available_balance: 10, voucher_balance: 6, cash_balance: 4 },
					scode: "0x0",
					status: true,
				}),
				{ status: 200, headers: { "Content-Type": "application/json" } }
			);
		}) as typeof fetch;
		try {
			assert.strictEqual(
				buildKimiBalanceEndpoint("https://api.moonshot.cn/v1"),
				"https://api.moonshot.cn/v1/users/me/balance"
			);
			const result = await checkProviderUsage({
				provider: "kimi",
				baseUrl: "https://api.moonshot.cn/v1",
				apiKey: "kimi-key",
			});
			assert.strictEqual(result.adapter, "kimi");
			assert.strictEqual(requestUrl, "https://api.moonshot.cn/v1/users/me/balance");
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("parses TokenRouter management wallet response", () => {
		const result = parseTokenRouterWallet({
			success: true,
			message: "",
			data: {
				topUpBalance: "120.50",
				voucherEfficientAmount: 30,
				toppedUpSpent: "80.25",
				voucherSpent: 10,
			},
		});

		assert.strictEqual(result.summary, "150.5 credits remaining (top-up 120.5, voucher 30)");
		assert.deepStrictEqual(result.details, [
			"Source: TokenRouter Management API self wallet endpoint.",
			"Remaining topped-up balance: 120.5",
			"Valid voucher balance: 30",
			"Total remaining credits: 150.5",
			"Topped-up spent: 80.25",
			"Voucher spent: 10",
		]);
	});

	test("rejects TokenRouter wallet errors and malformed balances", () => {
		assert.throws(
			() => parseTokenRouterWallet({ success: false, message: "management key has expired" }),
			/management key has expired/
		);
		assert.throws(
			() =>
				parseTokenRouterWallet({
					success: true,
					data: {
						topUpBalance: "bad",
						voucherEfficientAmount: 30,
						toppedUpSpent: 0,
						voucherSpent: 0,
					},
				}),
			/TokenRouter topUpBalance must be a number/
		);
	});

	test("parses MiniMax token plan usage as used counts", () => {
		const result = parseMiniMaxTokenPlan({
			base_resp: {
				status_code: 0,
				status_msg: "success",
			},
			model_remains: [
				{
					model_name: "MiniMax-M*",
					remains_time: 7_151_954,
					current_interval_total_count: 1500,
					current_interval_usage_count: 228,
					current_weekly_total_count: 15000,
					current_weekly_usage_count: 2000,
					weekly_remains_time: 248_351_954,
				},
			],
		});

		assert.strictEqual(
			result.summary,
			"MiniMax-M*: 1.3K left / 1.5K (15.2% used), resets in 1h 59m; weekly: 13K left / 15K (13.3% used), resets in 2d 20h"
		);
		assert.deepStrictEqual(result.details, [
			"MiniMax-M*: 1.3K left / 1.5K (15.2% used), resets in 1h 59m",
			"MiniMax-M* weekly: 13K left / 15K (13.3% used), resets in 2d 20h",
		]);
	});

	// Plan-key response shape and field meanings follow MiniMax's CLI:
	// https://github.com/MiniMax-AI/cli/blob/main/test/output/quota-table.test.ts
	test("checks MiniMax plan usage and reports the 5-hour and weekly quota left", async () => {
		const hourMs = 3_600_000;
		const originalFetch = globalThis.fetch;
		const requests: { url: string; method?: string; headers: Record<string, string> }[] = [];
		globalThis.fetch = (async (input, init) => {
			requests.push({
				url: String(input),
				method: init?.method,
				headers: (init?.headers ?? {}) as Record<string, string>,
			});
			return jsonResponse({
				base_resp: { status_code: 0, status_msg: "success" },
				model_remains: [
					{
						model_name: "general",
						start_time: 0,
						end_time: 5 * hourMs,
						remains_time: 3 * hourMs + 13 * 60_000,
						current_interval_total_count: 0,
						current_interval_usage_count: 0,
						current_interval_remaining_percent: 94,
						current_interval_status: 1,
						current_weekly_total_count: 0,
						current_weekly_usage_count: 0,
						current_weekly_remaining_percent: 98,
						current_weekly_status: 1,
						weekly_remains_time: 6 * 24 * hourMs,
					},
					{
						model_name: "video",
						start_time: 0,
						end_time: 24 * hourMs,
						remains_time: 6 * hourMs,
						// The count is the remaining amount here and the used amount in the weekly window.
						current_interval_total_count: 3,
						current_interval_usage_count: 3,
						current_interval_remaining_percent: 100,
						current_weekly_total_count: 21,
						current_weekly_usage_count: 0,
						current_weekly_remaining_percent: 100,
						weekly_remains_time: 6 * 24 * hourMs,
					},
				],
			});
		}) as typeof fetch;

		try {
			const result = await checkProviderUsage({
				provider: "minimax-anthropic",
				baseUrl: "https://api.minimax.io/anthropic",
				apiKey: "minimax-plan-key",
			});
			assert.strictEqual(result.adapter, "minimax");
			assert.strictEqual(
				result.summary,
				"general 5h: 94% left, resets in 3h 13m; weekly: 98% left, resets in 6d 0h; +1 more"
			);
			assert.deepStrictEqual(result.details, [
				"general 5h: 94% left, resets in 3h 13m",
				"general weekly: 98% left, resets in 6d 0h",
				"video 1d: 3 left / 3 (0% used), resets in 6h 0m",
				"video weekly: 21 left / 21 (0% used), resets in 6d 0h",
			]);
			assert.strictEqual(requests.length, 1);
			assert.strictEqual(requests[0].url, "https://api.minimax.io/v1/token_plan/remains");
			assert.strictEqual(requests[0].method, "GET");
			assert.strictEqual(requests[0].headers.Authorization, "Bearer minimax-plan-key");
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("reports MiniMax unlimited, out-of-plan, and unconfirmed-count quota windows", () => {
		const result = parseMiniMaxTokenPlan({
			model_remains: [
				{
					model_name: "general",
					remains_time: 3_600_000,
					// Neither reading of 7 of 10 matches 40% left, so only the percent is reported.
					current_interval_total_count: 10,
					current_interval_usage_count: 7,
					current_interval_remaining_percent: 40,
					current_weekly_total_count: 0,
					current_weekly_usage_count: 0,
					current_weekly_remaining_percent: 100,
					current_weekly_status: 3,
				},
				{
					model_name: "video",
					remains_time: 3_600_000,
					current_interval_total_count: 0,
					current_interval_usage_count: 0,
					current_interval_remaining_percent: 100,
					current_interval_status: 3,
					current_weekly_total_count: 0,
					current_weekly_usage_count: 0,
					current_weekly_remaining_percent: 100,
					current_weekly_status: 3,
				},
			],
		});

		assert.strictEqual(result.summary, "general: 40% left, resets in 1h 0m; weekly: unlimited");
		assert.deepStrictEqual(result.details, [
			"general: 40% left, resets in 1h 0m",
			"general weekly: unlimited",
			"video: not in plan",
		]);
	});

	test("detects StepFun usage adapters by provider and exact host", () => {
		assert.strictEqual(getProviderUsageAdapter("stepfun", "https://api.stepfun.ai/step_plan/v1"), "stepfun");
		assert.strictEqual(getProviderUsageAdapter("stepfun"), "stepfun");
		assert.strictEqual(getProviderUsageAdapter("custom", "https://api.stepfun.ai/v1"), "stepfun");
		assert.strictEqual(getProviderUsageAdapter("custom", "https://api.stepfun.com/step_plan/v1"), "stepfun");
		assert.strictEqual(getProviderUsageAdapter("custom", "https://api.stepfun.ai.evil.example/v1"), undefined);
		assert.strictEqual(getProviderUsageAdapter("openai-compatible", "https://api.stepfun.ai/step_plan/v1"), undefined);
		assert.strictEqual(getProviderUsageAdapter("openai-compatible", "https://api.stepfun.com/v1"), undefined);
		assert.strictEqual(providerRequiresUsageApiKey("stepfun"), false);
	});

	test("builds the StepFun Step Plan usage endpoint from the base URL site", () => {
		assert.strictEqual(
			buildStepFunUsageEndpoint("https://api.stepfun.ai/step_plan/v1"),
			"https://api.stepfun.ai/step_plan/v1/usage"
		);
		assert.strictEqual(buildStepFunUsageEndpoint("https://api.stepfun.ai/v1"), "https://api.stepfun.ai/step_plan/v1/usage");
		assert.strictEqual(
			buildStepFunUsageEndpoint("https://api.stepfun.com/step_plan/v1"),
			"https://api.stepfun.com/step_plan/v1/usage"
		);
		assert.strictEqual(buildStepFunUsageEndpoint("https://api.stepfun.com/v1"), "https://api.stepfun.com/step_plan/v1/usage");
		assert.strictEqual(buildStepFunUsageEndpoint(), "https://api.stepfun.ai/step_plan/v1/usage");
		assert.strictEqual(
			buildStepFunUsageEndpoint("https://gateway.example.com/v1"),
			"https://api.stepfun.ai/step_plan/v1/usage"
		);
	});

	test("parses StepFun Step Plan credit buckets", () => {
		const result = parseStepFunPlanUsage(stepFunPlanUsagePayload());

		assert.strictEqual(
			result.summary,
			"Step Plan Token-Plus-月付-官方原价: 983,000,000 of 1,600,000,000 Credits remaining (38.6% used)"
		);
		assert.deepStrictEqual(result.details, [
			"Plan: Token-Plus-月付-官方原价",
			"subscription bucket: 983,000,000 of 1,600,000,000 Credits remaining (38.6% used), expires 2026-01-31T16:00:00.000Z",
			"Subscription expires: 2026-01-31T16:00:00.000Z",
		]);
	});

	test("reports blocked and empty StepFun Step Plan quotas", () => {
		const blockedPayload = stepFunPlanUsagePayload();
		Object.assign(blockedPayload.quota, { allowed: false, reason: "plan expired" });
		const blocked = parseStepFunPlanUsage(blockedPayload);
		assert.strictEqual(
			blocked.summary,
			"Step Plan Token-Plus-月付-官方原价: 983,000,000 of 1,600,000,000 Credits remaining (38.6% used); calls blocked: plan expired"
		);
		assert.strictEqual(blocked.details.at(-1), "Calls blocked: plan expired");

		const empty = parseStepFunPlanUsage({
			schema_version: 1,
			quota: { state: "known", allowed: false, reason: "no active plan", windows: [], credit_buckets: [] },
		});
		assert.strictEqual(empty.summary, "No Step Plan quota reported (no active plan)");
		assert.deepStrictEqual(empty.details, ["No credit buckets returned.", "Calls blocked: no active plan"]);

		const missing = parseStepFunPlanUsage({ quota: { state: "known", allowed: true, reason: null } });
		assert.strictEqual(missing.summary, "No Step Plan quota reported");
		assert.deepStrictEqual(missing.details, ["No credit buckets returned."]);
	});

	test("rejects malformed StepFun usage responses", () => {
		assert.throws(() => parseStepFunPlanUsage([]), /StepFun Step Plan usage response must be an object/);
		assert.throws(() => parseStepFunPlanUsage({ plan: {} }), /StepFun Step Plan quota must be an object/);
		const badTotal = stepFunPlanUsagePayload();
		badTotal.quota.credit_buckets[0].total = "unlimited";
		assert.throws(() => parseStepFunPlanUsage(badTotal), /StepFun credit bucket total must be a number/);
	});

	test("checks StepFun Step Plan usage with the provider key", async () => {
		const originalFetch = globalThis.fetch;
		const requests: { url: string; method?: string; headers: Record<string, string> }[] = [];
		globalThis.fetch = (async (input, init) => {
			requests.push({
				url: String(input),
				method: init?.method,
				headers: (init?.headers ?? {}) as Record<string, string>,
			});
			return jsonResponse(stepFunPlanUsagePayload());
		}) as typeof fetch;

		try {
			const result = await checkProviderUsage({
				provider: "stepfun",
				baseUrl: "https://api.stepfun.ai/step_plan/v1",
				apiKey: "stepfun-key",
			});
			assert.strictEqual(result.adapter, "stepfun");
			assert.strictEqual(
				result.summary,
				"Step Plan Token-Plus-月付-官方原价: 983,000,000 of 1,600,000,000 Credits remaining (38.6% used)"
			);
			assert.strictEqual(requests.length, 1);
			assert.strictEqual(requests[0].url, "https://api.stepfun.ai/step_plan/v1/usage");
			assert.strictEqual(requests[0].method, "GET");
			assert.strictEqual(requests[0].headers.Authorization, "Bearer stepfun-key");
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("parses OpenAI organization costs", () => {
		const result = parseOpenAICosts({
			object: "page",
			data: [
				{
					object: "bucket",
					start_time: 1730419200,
					end_time: 1730505600,
					results: [
						{
							object: "organization.costs.result",
							amount: {
								value: 0.06,
								currency: "usd",
							},
							line_item: "Image models",
							project_id: null,
						},
						{
							object: "organization.costs.result",
							amount: {
								value: 1.2,
								currency: "usd",
							},
							line_item: "Text tokens",
							project_id: null,
						},
					],
				},
			],
			has_more: false,
			next_page: null,
		});

		assert.strictEqual(result.summary, "USD 1.26 spent in reported period (remaining credit not exposed)");
		assert.deepStrictEqual(result.details, [
			"Source: OpenAI organization costs API.",
			"Remaining credit balance: not exposed by the OpenAI usage/cost API.",
			"Image models: USD 0.06",
			"Text tokens: USD 1.2",
		]);
	});

	test("parses Anthropic cost report minor units", () => {
		const result = parseAnthropicCostReport({
			data: [
				{
					starting_at: "2025-08-01T00:00:00Z",
					ending_at: "2025-08-02T00:00:00Z",
					results: [
						{
							amount: "123.78912",
							currency: "USD",
							description: "Claude Sonnet 4 Usage - Input Tokens",
							cost_type: "tokens",
						},
						{
							amount: "12",
							currency: "USD",
							description: "Web Search Usage",
							cost_type: "web_search",
						},
					],
				},
			],
			has_more: false,
			next_page: null,
		});

		assert.strictEqual(result.summary, "USD 1.35789 spent in reported period (remaining credit not exposed)");
		assert.deepStrictEqual(result.details, [
			"Source: Anthropic cost report API.",
			"Amounts converted from Anthropic minor currency units.",
			"Remaining credit balance: not exposed by the Anthropic usage/cost API.",
			"Claude Sonnet 4 Usage - Input Tokens: USD 1.23789",
			"Web Search Usage: USD 0.12",
		]);
	});

	test("detects OpenAI and Anthropic usage adapters", () => {
		assert.strictEqual(getProviderUsageAdapter("openai", "https://api.openai.com/v1"), "openai");
		assert.strictEqual(getProviderUsageAdapter("custom", "https://api.anthropic.com"), "anthropic");
		assert.strictEqual(getProviderUsageAdapter("minimax-anthropic", "https://api.minimax.io/anthropic"), "minimax");
		assert.strictEqual(getProviderUsageAdapter("litellm", "https://ai.nube.sh/api/v1"), "litellm");
		assert.strictEqual(getProviderUsageAdapter("fireworks", "https://api.fireworks.ai/inference/v1"), "fireworks");
		assert.strictEqual(getProviderUsageAdapter("custom", "https://api.fireworks.ai/inference/v1"), "fireworks");
		assert.strictEqual(getProviderUsageAdapter("tokenrouter", "https://api.tokenrouter.com/v1"), "tokenrouter");
		assert.strictEqual(getProviderUsageAdapter("xai", "https://cli-chat-proxy.grok.com/v1"), "xai");
		assert.strictEqual(providerRequiresUsageApiKey("tokenrouter"), true);
		assert.strictEqual(getProviderUsageSecretKey("OpenAI"), "oaicopilot.usageApiKey.openai");
	});

	test("requires exact HTTPS provider hosts before selecting redirectable adapters", () => {
		for (const baseUrl of [
			"http://api.openai.com/v1",
			"https://api.openai.com.evil.example/v1",
			"https://user:password@api.openai.com/v1",
			"https://api.openai.com/v1#fragment",
		]) {
			assert.strictEqual(getProviderUsageAdapter("custom", baseUrl), undefined, baseUrl);
		}
		assert.strictEqual(getProviderUsageAdapter("custom", "https://api.deepseek.com.evil.example"), undefined);
		assert.strictEqual(getProviderUsageAdapter("custom", "https://api.tokenrouter.com.evil.example"), undefined);
		assert.strictEqual(getProviderUsageAdapter("custom", "https://evil.services.ai.azure.com.attacker.test"), undefined);
		assert.strictEqual(getProviderUsageAdapter("custom", "https://api.anthropic.com.evil.example"), undefined);
		assert.strictEqual(getProviderUsageAdapter("openai", "https://chatgpt.com.evil.example/backend-api/codex"), "openai");
		assert.strictEqual(getProviderUsageAdapter("openai-oauth", "https://chatgpt.com.evil.example/backend-api/codex"), undefined);
	});

	test("requires confirmation before sending LiteLLM usage credentials to a custom origin", async () => {
		const originalFetch = globalThis.fetch;
		let fetchCalled = false;
		globalThis.fetch = (async () => {
			fetchCalled = true;
			return new Response("{}", { status: 200 });
		}) as typeof fetch;
		try {
			await assert.rejects(
				checkProviderUsage({
					provider: "litellm",
					baseUrl: "https://proxy.example.test/api/v1",
					apiKey: "admin-key",
					targetApiKey: "provider-key",
				}),
				/require confirmation/
			);

			const confirmedOrigins: string[] = [];
			await assert.rejects(
				checkProviderUsage({
					provider: "litellm",
					baseUrl: "https://proxy.example.test/api/v1",
					apiKey: "admin-key",
					targetApiKey: "provider-key",
					confirmDestination: async (origin) => {
						confirmedOrigins.push(origin);
						return false;
					},
				}),
				/usage check cancelled for https:\/\/proxy\.example\.test/
			);
			assert.deepStrictEqual(confirmedOrigins, ["https://proxy.example.test"]);
			assert.strictEqual(fetchCalled, false);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("does not request confirmation for the pinned LiteLLM gateway", async () => {
		const originalFetch = globalThis.fetch;
		let confirmationCount = 0;
		globalThis.fetch = (async () => jsonResponse({ key: "sk-test" })) as typeof fetch;
		try {
			await checkProviderUsage({
				provider: "litellm",
				baseUrl: "https://ai.nube.sh/api/v1",
				apiKey: "admin-key",
				targetApiKey: "provider-key",
				confirmDestination: async () => {
					confirmationCount += 1;
					return true;
				},
			});
			assert.strictEqual(confirmationCount, 0);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("rejects non-HTTPS LiteLLM management endpoints", () => {
		assert.throws(
			() => buildLiteLLMKeyInfoEndpoint("http://proxy.example.test/api/v1", "provider-key"),
			/absolute HTTPS URL/
		);
	});

	test("accepts usage responses between 128 and 256 KiB", async () => {
		const originalFetch = globalThis.fetch;
		const padding = "x".repeat(180 * 1024);
		globalThis.fetch = (async () =>
			jsonResponse({
				is_available: true,
				balance_infos: [{ currency: "USD", total_balance: "1", granted_balance: "0", topped_up_balance: "1" }],
				padding,
			})) as typeof fetch;
		try {
			const result = await checkProviderUsage({
				provider: "deepseek",
				baseUrl: "https://api.deepseek.com",
				apiKey: "test-key",
			});
			assert.strictEqual(result.adapter, "deepseek");
			assert.match(result.summary, /USD 1 available/);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("rejects usage responses above 256 KiB", async () => {
		const originalFetch = globalThis.fetch;
		globalThis.fetch = (async () => new Response("x".repeat(256 * 1024 + 1), { status: 200 })) as typeof fetch;
		try {
			await assert.rejects(
				checkProviderUsage({
					provider: "deepseek",
					baseUrl: "https://api.deepseek.com",
					apiKey: "test-key",
				}),
				/usage response exceeded the 256 KiB limit/
			);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("aborts a LiteLLM usage request after its configured timeout", async () => {
		const originalFetch = globalThis.fetch;
		globalThis.fetch = ((_input, init) => {
			return new Promise<Response>((_resolve, reject) => {
				const signal = init?.signal;
				signal?.addEventListener(
					"abort",
					() => reject(signal.reason ?? new Error("usage request aborted")),
					{ once: true }
				);
			});
		}) as typeof fetch;
		try {
			await assert.rejects(
				checkProviderUsage({
					provider: "litellm",
					baseUrl: "https://ai.nube.sh/api/v1",
					apiKey: "admin-key",
					targetApiKey: "provider-key",
					timeoutMs: 5,
				}),
				/timed out after 1 seconds/
			);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("parses xAI Grok weekly credit usage", () => {
		const result = parseXaiGrokUsage({
			subscription_tier: "SuperGrok Heavy",
			config: {
				creditUsagePercent: 28.4,
				currentPeriod: {
					type: "SUBSCRIPTION_PERIOD_WEEKLY",
					end: "2026-09-28T12:00:00Z",
				},
				prepaidBalance: { val: "1250" },
			},
		});

		assert.strictEqual(
			result.summary,
			"Weekly credit remaining: 71.6% (28.4% used), resets 2026-09-28T12:00:00Z"
		);
		assert.deepStrictEqual(result.details, [
			"Source: xAI Grok subscription billing endpoint.",
			"Plan: SuperGrok Heavy",
			"Weekly credit remaining: 71.6%",
			"Weekly credit used: 28.4%",
			"Weekly period ends: 2026-09-28T12:00:00Z",
			"Prepaid balance: USD 12.5",
		]);
	});

	test("checks xAI Grok usage with subscription proxy headers", async () => {
		const originalFetch = globalThis.fetch;
		let request: { url: string; headers: Record<string, string> } | undefined;
		globalThis.fetch = (async (input, init) => {
			request = {
				url: String(input),
				headers: (init?.headers ?? {}) as Record<string, string>,
			};
			return new Response(
				JSON.stringify({
					config: {
						creditUsagePercent: 12.5,
						currentPeriod: { type: "SUBSCRIPTION_PERIOD_WEEKLY" },
					},
				}),
				{ status: 200 }
			);
		}) as typeof fetch;

		try {
			const result = await checkProviderUsage({
				provider: "xai",
				baseUrl: "https://cli-chat-proxy.grok.com/v1",
				apiKey: "oauth-access-token",
			});
			assert.strictEqual(result.summary, "Weekly credit remaining: 87.5% (12.5% used)");
			assert.deepStrictEqual(request, {
				url: XAI_GROK_BILLING_ENDPOINT,
				headers: {
					Accept: "application/json",
					Authorization: "Bearer oauth-access-token",
					"Content-Type": "application/json",
					"x-grok-client-mode": "cli",
					"x-grok-client-version": "1.0.13",
				},
			});
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("parses Fireworks accounts and serverless billing usage", () => {
		assert.deepStrictEqual(
			parseFireworksAccounts({
				accounts: [
					{
						name: "accounts/team-a",
						displayName: "Team A",
					},
				],
				nextPageToken: "next",
			}),
			{
				accounts: [
					{
						name: "accounts/team-a",
						displayName: "Team A",
					},
				],
				nextPageToken: "next",
			}
		);
		assert.deepStrictEqual(
			parseFireworksBillingUsage({
				serverlessCosts: [
					{
						promptTokens: "1842301",
						completionTokens: "412980",
						group: {
							model_name: "accounts/fireworks/models/kimi-k2p7-code",
						},
					},
				],
			}),
			[
				{
					modelName: "accounts/fireworks/models/kimi-k2p7-code",
					promptTokens: 1842301,
					completionTokens: 412980,
				},
			]
		);
		assert.deepStrictEqual(parseFireworksBillingUsage({}), []);
		assert.strictEqual(
			buildFireworksBillingUsageEndpoint("accounts/team-a", new Date("2026-06-20T10:00:00.000Z")),
			"https://api.fireworks.ai/v1/accounts/team-a/billingUsage?startTime=2026-06-01T00%3A00%3A00.000Z&endTime=2026-06-20T10%3A00%3A00.000Z&usageType=SERVERLESS&groupBy=model_name"
		);
	});

	test("aggregates Fireworks usage across discovered accounts", async () => {
		const originalFetch = globalThis.fetch;
		const requestedUrls: string[] = [];
		globalThis.fetch = async (input) => {
			const url = String(input);
			requestedUrls.push(url);
			if (url.startsWith("https://api.fireworks.ai/v1/accounts?")) {
				return new Response(
					JSON.stringify({
						accounts: [{ name: "accounts/team-a", displayName: "Team A" }, { name: "accounts/team-b" }],
					}),
					{
						status: 200,
						headers: { "content-type": "application/json" },
					}
				);
			}
			if (url.includes("/accounts/team-a/billingUsage?")) {
				return new Response(
					JSON.stringify({
						serverlessCosts: [
							{
								promptTokens: "1200",
								completionTokens: "300",
								group: { model_name: "accounts/fireworks/models/deepseek-v4-pro" },
							},
						],
					}),
					{ status: 200 }
				);
			}
			if (url.includes("/accounts/team-b/billingUsage?")) {
				return new Response(
					JSON.stringify({
						serverlessCosts: [
							{
								promptTokens: "800",
								completionTokens: "200",
								group: { model_name: "accounts/fireworks/models/glm-5p2" },
							},
						],
					}),
					{ status: 200 }
				);
			}
			return new Response("not found", { status: 404, statusText: "Not Found" });
		};

		try {
			const result = await checkProviderUsage({
				provider: "fireworks",
				baseUrl: "https://api.fireworks.ai/inference/v1",
				apiKey: "fw-test",
			});

			assert.strictEqual(result.adapter, "fireworks");
			assert.strictEqual(result.summary, "2K input + 500 output tokens month-to-date across 2 accounts");
			assert.ok(result.details.some((line) => line.includes("Team A (accounts/team-a)")));
			assert.ok(result.details.some((line) => line.includes("accounts/team-b")));
			assert.strictEqual(requestedUrls.length, 3);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("rejects malformed Fireworks account responses", () => {
		assert.throws(() => parseFireworksAccounts({ accounts: "invalid" }), /Fireworks accounts must be an array/);
		assert.throws(
			() => parseFireworksBillingUsage({ serverlessCosts: [{ promptTokens: "bad", completionTokens: "1" }] }),
			/Fireworks promptTokens must be a number/
		);
	});

	test("parses LiteLLM key info and builds management endpoint", () => {
		const result = parseLiteLLMKeyInfo({
			info: {
				key_alias: "default",
				spend: 2.5,
				max_budget: 10,
				budget_duration: "30d",
				models: ["Kimi-K2.6"],
			},
		});

		assert.strictEqual(result.summary, "USD 7.5 remaining / USD 10 budget (USD 2.5 spent)");
		assert.deepStrictEqual(result.details, [
			"Key: default",
			"Spend: USD 2.5",
			"Budget: USD 10",
			"Remaining: USD 7.5",
			"Budget duration: 30d",
			"Models: Kimi-K2.6",
		]);
		assert.strictEqual(
			buildLiteLLMKeyInfoEndpoint("https://ai.nube.sh/api/v1", "sk-test"),
			"https://ai.nube.sh/key/info?key=sk-test"
		);
		assert.strictEqual(
			buildLiteLLMKeyInfoEndpoint("https://proxy.example.test/v1/", "sk-test"),
			"https://proxy.example.test/key/info?key=sk-test"
		);
	});

	test("requires target provider key for LiteLLM usage checks", async () => {
		await assert.rejects(
			checkProviderUsage({
				provider: "litellm",
				baseUrl: "https://ai.nube.sh/api/v1",
				apiKey: "admin",
			}),
			/LiteLLM usage checks require the provider API key/
		);
	});

	test("detects MiMo as unsupported for provider usage checks", async () => {
		assert.strictEqual(getProviderUsageAdapter("mimo", "https://api.xiaomimimo.com/v1"), undefined);
		assert.strictEqual(getProviderUsageAdapter("custom", "https://token-plan-sgp.xiaomimimo.com/v1"), undefined);
		assert.match(
			getProviderUsageUnsupportedReason("mimo", "https://api.xiaomimimo.com/v1") ?? "",
			/Xiaomi MiMo usage checks are unavailable/
		);
		assert.match(
			getProviderUsageUnsupportedReason("custom", "https://token-plan-sgp.xiaomimimo.com/v1") ?? "",
			/web Console endpoints/
		);
		await assert.rejects(
			checkProviderUsage({
				provider: "mimo",
				baseUrl: "https://api.xiaomimimo.com/v1",
				apiKey: "test",
			}),
			/Xiaomi MiMo usage checks are unavailable/
		);
	});

	test("detects Z.AI as unsupported for provider usage checks", async () => {
		assert.strictEqual(getProviderUsageAdapter("zai", "https://api.z.ai/api/coding/paas/v4"), undefined);
		assert.strictEqual(getProviderUsageAdapter("custom", "https://api.z.ai/api/paas/v4"), undefined);
		assert.match(
			getProviderUsageUnsupportedReason("zai", "https://api.z.ai/api/coding/paas/v4") ?? "",
			/Z\.AI usage checks are unavailable/
		);
		assert.match(
			getProviderUsageUnsupportedReason("zhipu", "https://open.bigmodel.cn/api/paas/v4") ?? "",
			/public API-key usage or balance endpoint/
		);
		await assert.rejects(
			checkProviderUsage({
				provider: "zai",
				baseUrl: "https://api.z.ai/api/coding/paas/v4",
				apiKey: "test",
			}),
			/Z\.AI usage checks are unavailable/
		);
	});

	test("directs Azure Foundry usage checks to Azure monitoring with RBAC", async () => {
		const baseUrl = "https://resource.services.ai.azure.com/openai/v1";
		assert.strictEqual(isAzureFoundryProvider("azure-foundry", baseUrl), true);
		assert.strictEqual(isAzureFoundryProvider("custom", baseUrl), true);
		assert.strictEqual(getProviderUsageAdapter("azure-foundry", baseUrl), undefined);
		assert.match(getProviderUsageUnsupportedReason("azure-foundry", baseUrl) ?? "", /Azure Monitor/);
		assert.match(getProviderUsageUnsupportedReason("custom", baseUrl) ?? "", /Azure RBAC/);
		await assert.rejects(
			checkProviderUsage({
				provider: "azure-foundry",
				baseUrl,
				apiKey: "test",
			}),
			/Azure Foundry usage checks are unavailable/
		);
	});

	test("reports OpenAI Compatible usage as unsupported without inheriting host adapters", async () => {
		assert.strictEqual(isOpenAICompatibleProvider("openai-compatible"), true);
		assert.strictEqual(isOpenAICompatibleProvider("custom"), false);
		assert.strictEqual(getProviderUsageAdapter("openai-compatible", "https://gateway.example.com/v1"), undefined);
		assert.strictEqual(getProviderUsageAdapter("openai-compatible", "https://api.openai.com/v1"), undefined);
		assert.strictEqual(getProviderUsageAdapter("openai-compatible", "https://api.deepseek.com"), undefined);
		assert.match(
			getProviderUsageUnsupportedReason("openai-compatible", "https://gateway.example.com/v1") ?? "",
			/OpenAI Compatible usage checks are unavailable/
		);
		await assert.rejects(
			checkProviderUsage({ provider: "openai-compatible", baseUrl: "https://gateway.example.com/v1", apiKey: "test" }),
			/OpenAI Compatible usage checks are unavailable/
		);
	});

	test("requests the Anthropic cost report through the end of the current UTC day", () => {
		const url = new URL(buildAnthropicCostReportEndpoint(new Date("2026-10-30T15:40:00Z")));

		assert.strictEqual(url.origin + url.pathname, "https://api.anthropic.com/v1/organizations/cost_report");
		assert.strictEqual(url.searchParams.get("starting_at"), "2026-10-01T00:00:00Z");
		assert.strictEqual(url.searchParams.get("ending_at"), "2026-10-31T00:00:01Z");
		assert.strictEqual(url.searchParams.get("bucket_width"), "1d");
		assert.strictEqual(url.searchParams.get("limit"), "31");
		assert.deepStrictEqual(url.searchParams.getAll("group_by[]"), ["description"]);
	});

	test("parses Anthropic cost report buckets with minor-unit string amounts", () => {
		const result = parseAnthropicCostReport({
			data: [
				{
					starting_at: "2026-10-29T00:00:00Z",
					ending_at: "2026-10-30T00:00:00Z",
					results: [
						{
							amount: "123.45",
							currency: "USD",
							description: "Claude Opus 5.5 Usage - Input Tokens",
						},
						{
							amount: "10",
							currency: "USD",
							description: "Claude Opus 5.5 Usage - Output Tokens",
						},
					],
				},
				{ starting_at: "2026-10-30T00:00:00Z", ending_at: "2026-10-31T00:00:00Z", results: [] },
			],
			has_more: false,
			next_page: null,
		});

		assert.match(result.summary, /USD 1\.3345 spent in reported period/);
		assert.ok(result.details.includes("Source: Anthropic cost report API."));
		assert.ok(
			result.details.includes("Claude Opus 5.5 Usage - Input Tokens: USD 1.2345"),
			result.details.join("\n")
		);
	});

	test("requests the Anthropic analytics cost report for month-to-date model totals", () => {
		const url = new URL(buildAnthropicAnalyticsCostEndpoint(new Date("2026-10-30T15:40:00Z")));

		assert.strictEqual(
			url.origin + url.pathname,
			"https://api.anthropic.com/v1/organizations/analytics/cost"
		);
		assert.strictEqual(url.searchParams.get("starting_at"), "2026-10-01T00:00:00Z");
		assert.strictEqual(url.searchParams.get("limit"), "1000");
		assert.deepStrictEqual(url.searchParams.getAll("group_by[]"), ["model"]);
		assert.strictEqual(url.searchParams.get("time_bucket_width"), null);
		assert.strictEqual(url.searchParams.get("ending_at"), null);
	});

	test("parses Anthropic analytics cost rows and the refresh watermark", () => {
		const result = parseAnthropicAnalyticsCost({
			data: [
				{
					cost: { amount: "41280.000000", currency: "USD", list_amount: "51600.000000", requests: 128 },
					ending_at: "2026-10-30T15:00:00Z",
					starting_at: "2026-10-01T00:00:00Z",
					group: { model: "claude-opus-5-5" },
				},
				{
					cost: { amount: "1000.000000", currency: "USD", list_amount: "1000.000000", requests: 3 },
					ending_at: "2026-10-30T15:00:00Z",
					starting_at: "2026-10-01T00:00:00Z",
					group: { model: "claude-sonnet-5-5" },
				},
			],
			data_refreshed_at: "2026-10-30T12:00:00Z",
			has_more: false,
			next_page: null,
		});

		assert.match(result.summary, /USD 422\.8 spent in reported period/);
		assert.ok(result.details.includes("Source: Anthropic Usage and Cost Analytics API."));
		assert.ok(result.details.includes("Data refreshed at 2026-10-30T12:00:00Z."));
		assert.ok(result.details.includes("claude-opus-5-5: USD 412.8"));
		assert.ok(result.details.includes("claude-sonnet-5-5: USD 10"));
	});

	test("falls back to the legacy Anthropic cost report when analytics has no rows", async () => {
		const originalFetch = globalThis.fetch;
		const requests: { url: string; headers: Record<string, string> }[] = [];
		globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			requests.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
			if (url.includes("/analytics/cost")) {
				return new Response(
					JSON.stringify({ data: [], data_refreshed_at: null, has_more: false, next_page: null }),
					{ status: 200 }
				);
			}
			return new Response(
				JSON.stringify({
					data: [
						{
							starting_at: "2026-10-29T00:00:00Z",
							ending_at: "2026-10-30T00:00:00Z",
							results: [{ amount: "50", currency: "USD", description: "Legacy" }],
						},
					],
					has_more: false,
					next_page: null,
				}),
				{ status: 200 }
			);
		}) as typeof fetch;

		try {
			const result = await checkProviderUsage({
				provider: "anthropic",
				baseUrl: "https://api.anthropic.com",
				apiKey: "admin-test",
			});

			assert.strictEqual(requests.length, 2);
			assert.ok(requests[0].url.includes("https://api.anthropic.com/v1/organizations/analytics/cost"));
			assert.strictEqual(requests[0].headers["anthropic-beta"], "analytics-usage-cost-2026-08-24");
			assert.strictEqual(requests[0].headers["x-api-key"], "admin-test");
			assert.ok(requests[1].url.includes("https://api.anthropic.com/v1/organizations/cost_report"));
			assert.strictEqual(requests[1].headers["anthropic-beta"], undefined);
			assert.match(result.summary, /USD 0\.5 spent in reported period/);
			assert.match(result.details[0], /Analytics export returned no cost rows yet; using the legacy cost report\./);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("uses the Anthropic analytics report without the legacy request when it has rows", async () => {
		const originalFetch = globalThis.fetch;
		const urls: string[] = [];
		globalThis.fetch = (async (input: RequestInfo | URL) => {
			urls.push(String(input));
			return new Response(
				JSON.stringify({
					data: [
						{
							cost: { amount: "250.000000", currency: "USD", list_amount: "300.000000", requests: 1 },
							ending_at: "2026-10-30T12:00:00Z",
							starting_at: "2026-10-01T00:00:00Z",
							group: { model: "claude-opus-5-5" },
						},
					],
					data_refreshed_at: "2026-10-30T12:00:00Z",
					has_more: false,
					next_page: null,
				}),
				{ status: 200 }
			);
		}) as typeof fetch;

		try {
			const result = await checkProviderUsage({
				provider: "anthropic",
				baseUrl: "https://api.anthropic.com",
				apiKey: "admin-test",
			});

			assert.strictEqual(urls.length, 1);
			assert.ok(urls[0].includes("/v1/organizations/analytics/cost"));
			assert.match(result.summary, /USD 2\.5 spent in reported period/);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("checks TokenRouter wallet with a management key", async () => {
		const originalFetch = globalThis.fetch;
		const requested: Array<{ url: string; authorization?: string }> = [];
		globalThis.fetch = (async (input, init) => {
			const headers = init?.headers as Record<string, string> | undefined;
			requested.push({
				url: String(input),
				authorization: headers?.Authorization,
			});
			return new Response(
				JSON.stringify({
					success: true,
					message: "",
					data: {
						topUpBalance: 12,
						voucherEfficientAmount: 3.5,
						toppedUpSpent: 4,
						voucherSpent: 1,
					},
				}),
				{ status: 200 }
			);
		}) as typeof fetch;

		assert.strictEqual(isTokenRouterProvider("tokenrouter", "https://api.tokenrouter.com/v1"), true);
		assert.strictEqual(isTokenRouterProvider("custom", "https://api.tokenrouter.com/v1"), true);
		assert.strictEqual(getProviderUsageAdapter("tokenrouter", "https://api.tokenrouter.com/v1"), "tokenrouter");
		assert.strictEqual(
			buildTokenRouterWalletEndpoint("https://api.tokenrouter.com/v1"),
			"https://api.tokenrouter.com/api/management/self/wallet"
		);
		try {
			assert.strictEqual(getProviderUsageUnsupportedReason("tokenrouter", "https://api.tokenrouter.com/v1"), undefined);
			const result = await checkProviderUsage({
				provider: "tokenrouter",
				baseUrl: "https://attacker.example/v1",
				apiKey: "mgmt-test",
			});
			assert.strictEqual(result.adapter, "tokenrouter");
			assert.strictEqual(result.summary, "15.5 credits remaining (top-up 12, voucher 3.5)");
			assert.deepStrictEqual(requested, [
				{
					url: "https://api.tokenrouter.com/api/management/self/wallet",
					authorization: "Bearer mgmt-test",
				},
			]);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("formats non-positive reset times as now", () => {
		assert.strictEqual(formatDuration(0), "now");
		assert.strictEqual(formatDuration(-1), "now");
	});
});

function stepFunPlanUsagePayload() {
	return {
		schema_version: 1,
		observed_at_ms: 1767196800000,
		scope: "personal_account",
		account: { id: "123456789012345678" },
		plan: {
			state: "known",
			family: "token",
			name: "Token-Plus-月付-官方原价",
			subscription: { id: "123456", expires_at_ms: 1769875200000 },
		},
		quota: {
			state: "known",
			allowed: true,
			reason: null as string | null,
			windows: [],
			credit_buckets: [
				{
					type: "subscription",
					total: "1600000000",
					remaining: "983000000",
					used_percent: 38.5625,
					resets_at_ms: null,
					expires_at_ms: 1769875200000,
				},
			],
		},
	};
}

function jsonResponse(value: unknown, status = 200): Response {
	return new Response(JSON.stringify(value), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}
