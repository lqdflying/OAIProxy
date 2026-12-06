import * as assert from "assert";
import * as vscode from "vscode";
import type { HFModelItem } from "../types";
import { AnthropicApi } from "../anthropic/anthropicApi";
import { getLatestCacheHitUsage, getLatestCacheUsage, resetCacheUsageForTests } from "../cacheUsage";
import { MODEL_PRESETS } from "../modelPresets";
import {
	applyOpenAIPromptCache,
	extractCacheUsage,
	isAnthropicPromptCacheEnabled,
	logCacheUsage,
	parseCacheControlPart,
} from "../promptCache";

suite("promptCache", () => {
	teardown(() => {
		resetCacheUsageForTests();
	});

	test("applies OpenAI prompt cache key only for official OpenAI by default", () => {
		const openaiBody: Record<string, unknown> = {};
		applyOpenAIPromptCache(openaiBody, {
			model: model({ id: "gpt-5.1", owned_by: "openai" }),
			baseUrl: "https://api.openai.com/v1",
			modelId: "gpt-5.1",
		});

		assert.strictEqual(openaiBody.prompt_cache_key, "oaiproxy-openai-gpt-5.1");

		const deepseekBody: Record<string, unknown> = {};
		applyOpenAIPromptCache(deepseekBody, {
			model: model({ id: "deepseek-chat", owned_by: "deepseek" }),
			baseUrl: "https://api.deepseek.com",
			modelId: "deepseek-chat",
		});

		assert.strictEqual(deepseekBody.prompt_cache_key, undefined);

		const mimoBody: Record<string, unknown> = {};
		applyOpenAIPromptCache(mimoBody, {
			model: model({ id: "mimo-v2.5-pro", owned_by: "mimo" }),
			baseUrl: "https://api.xiaomimimo.com/v1",
			modelId: "mimo-v2.5-pro",
		});

		assert.strictEqual(mimoBody.prompt_cache_key, undefined);

		const tokenrouterBody: Record<string, unknown> = {};
		applyOpenAIPromptCache(tokenrouterBody, {
			model: model({ id: "qwen/qwen3.8-max", owned_by: "tokenrouter" }),
			baseUrl: "https://api.tokenrouter.com/v1",
			modelId: "qwen/qwen3.8-max",
		});

		assert.strictEqual(tokenrouterBody.prompt_cache_key, undefined);
		assert.strictEqual(tokenrouterBody.user, undefined);

		const azureFoundryBody: Record<string, unknown> = {};
		applyOpenAIPromptCache(azureFoundryBody, {
			model: model({ id: "Kimi-K2.6", owned_by: "azure-foundry", apiMode: "azure-foundry" }),
			baseUrl: "https://resource.services.ai.azure.com/openai/v1",
			modelId: "Kimi-K2.6",
		});

		assert.strictEqual(azureFoundryBody.prompt_cache_key, undefined);
		assert.strictEqual(azureFoundryBody.prompt_cache_retention, undefined);
		assert.strictEqual(azureFoundryBody.user, undefined);
	});

	test("applies a stable prompt cache key to Codex OAuth", () => {
		const body: Record<string, unknown> = {};
		applyOpenAIPromptCache(body, {
			model: model({ id: "gpt-6-astra", owned_by: "openai-oauth", authMode: "oauth" }),
			baseUrl: "https://chatgpt.com/backend-api/codex",
			modelId: "gpt-6-astra",
		});

		assert.strictEqual(body.prompt_cache_key, "oaiproxy-openai-oauth-gpt-6-astra");
	});

	test("uses a caller-provided Codex conversation cache key", () => {
		const body: Record<string, unknown> = {};
		applyOpenAIPromptCache(body, {
			model: model({ id: "gpt-6-astra", owned_by: "openai-oauth", authMode: "oauth" }),
			baseUrl: "https://chatgpt.com/backend-api/codex",
			modelId: "gpt-6-astra",
			promptCacheKey: "oaiproxy-openai-oauth-conversation-123",
		});

		assert.strictEqual(body.prompt_cache_key, "oaiproxy-openai-oauth-conversation-123");
	});

	test("respects explicit OpenAI prompt cache configuration", () => {
		const body: Record<string, unknown> = {
			prompt_cache_key: "from-extra",
		};
		applyOpenAIPromptCache(body, {
			model: model({
				id: "custom-model",
				owned_by: "custom",
				prompt_cache: {
					key: "configured-key",
					retention: "24h",
				},
			}),
			baseUrl: "https://example.test/v1",
			modelId: "custom-model",
		});

		assert.strictEqual(body.prompt_cache_key, "from-extra");
		assert.strictEqual(body.prompt_cache_retention, "24h");
	});

	test("uses Fireworks user affinity without sending OpenAI prompt cache fields", () => {
		const body: Record<string, unknown> = {};
		applyOpenAIPromptCache(body, {
			model: model({
				id: "accounts/fireworks/models/kimi-k2p7-code",
				owned_by: "fireworks",
				prompt_cache: {
					enabled: true,
				},
			}),
			baseUrl: "https://api.fireworks.ai/inference/v1",
			modelId: "accounts/fireworks/models/kimi-k2p7-code",
		});

		assert.strictEqual(body.user, "oaiproxy-fireworks-accounts-fireworks-models-kimi-k2p7-code");
		assert.strictEqual(body.prompt_cache_key, undefined);
		assert.strictEqual(body.prompt_cache_retention, undefined);
	});

	test("enables Anthropic cache control by default only for the official Anthropic endpoint", () => {
		assert.strictEqual(
			isAnthropicPromptCacheEnabled(
				model({
					id: "claude-sonnet",
					owned_by: "anthropic",
					apiMode: "anthropic",
					baseUrl: "https://api.anthropic.com",
				})
			),
			true
		);
		assert.strictEqual(
			isAnthropicPromptCacheEnabled(
				model({
					id: "custom",
					owned_by: "custom",
					apiMode: "anthropic",
					baseUrl: "https://example.test/anthropic",
				})
			),
			false
		);
		assert.strictEqual(
			isAnthropicPromptCacheEnabled(
				model({
					id: "claude-sonnet",
					owned_by: "anthropic",
					apiMode: "anthropic",
					baseUrl: "https://api.anthropic.com",
					prompt_cache: {
						enabled: false,
					},
				})
			),
			false
		);
	});

	test("sends no cache_control to MiniMax's Anthropic-compatible endpoint", () => {
		// MiniMax caches automatically and documents cache_control as unsupported for
		// MiniMax-M4, MiniMax-M3.1-Flash, and MiniMax-M3.
		// https://platform.minimax.io/docs/api-reference/text-chat-anthropic
		const preset = MODEL_PRESETS.find((item) => item.id === "minimax-m4-anthropic");
		assert.ok(preset);
		const explicitOptIn = { enabled: true, anthropic: { enabled: true, cache_system: true, cache_tools: true } };
		const models: HFModelItem[] = [
			preset.model,
			// A card saved from an earlier release carries an explicit opt-in block.
			{ ...preset.model, prompt_cache: explicitOptIn },
			// A manual model identified only by its base URL.
			model({
				id: "MiniMax-M3",
				owned_by: "custom",
				apiMode: "anthropic",
				baseUrl: "https://api.minimax.io/anthropic",
				prompt_cache: explicitOptIn,
			}),
		];
		const cacheControlPart = () =>
			new vscode.LanguageModelDataPart(new TextEncoder().encode("ephemeral"), "cache_control");

		for (const um of models) {
			assert.strictEqual(isAnthropicPromptCacheEnabled(um), false);

			const api = new AnthropicApi(um.id);
			const messages = api.convertMessages(
				[
					{
						role: 0 as vscode.LanguageModelChatMessageRole,
						name: undefined,
						content: [new vscode.LanguageModelTextPart("system prompt"), cacheControlPart()],
					} as unknown as vscode.LanguageModelChatRequestMessage,
					{
						role: vscode.LanguageModelChatMessageRole.User,
						name: undefined,
						content: [new vscode.LanguageModelTextPart("stable context"), cacheControlPart()],
					} as unknown as vscode.LanguageModelChatRequestMessage,
				],
				{ includeReasoningInRequest: false },
				um
			);
			const body = api.prepareRequestBody(
				{
					model: um.id,
					messages,
					stream: true,
				},
				um,
				{
					requestInitiator: "test",
					tools: [
						{
							name: "get_weather",
							description: "Get weather",
							inputSchema: {
								type: "object",
								properties: {},
							},
						},
					],
					toolMode: vscode.LanguageModelChatToolMode.Auto,
				} as unknown as vscode.ProvideLanguageModelChatResponseOptions
			);

			assert.strictEqual(body.system, "system prompt");
			assert.deepStrictEqual(body.messages, [{ role: "user", content: [{ type: "text", text: "stable context" }] }]);
			assert.strictEqual(body.tools?.length, 1);
			assert.strictEqual(JSON.stringify(body).includes("cache_control"), false);
		}
	});

	test("parses cache_control data parts", () => {
		const data = new TextEncoder().encode(JSON.stringify({ type: "ephemeral", ttl: "1h" }));
		const part = new vscode.LanguageModelDataPart(data, "cache_control");

		assert.deepStrictEqual(parseCacheControlPart(part), {
			type: "ephemeral",
			ttl: "1h",
		});
	});

	test("extracts provider cache usage shapes", () => {
		assert.deepStrictEqual(
			extractCacheUsage({
				usage: {
					prompt_tokens: 2000,
					prompt_tokens_details: {
						cached_tokens: 1500,
					},
				},
			}),
			{
				inputTokens: 2000,
				cachedTokens: 1500,
			}
		);

		assert.deepStrictEqual(
			extractCacheUsage({
				usage: {
					prompt_cache_hit_tokens: 120,
					prompt_cache_miss_tokens: 30,
				},
			}),
			{
				promptCacheHitTokens: 120,
				promptCacheMissTokens: 30,
			}
		);

		assert.deepStrictEqual(
			extractCacheUsage({
				type: "response.completed",
				response: {
					usage: {
						input_tokens: 4096,
						output_tokens: 12,
						total_tokens: 4108,
						input_tokens_details: {
							cached_tokens: 3072,
						},
					},
				},
			}),
			{
				inputTokens: 4096,
				outputTokens: 12,
				totalTokens: 4108,
				cachedTokens: 3072,
			}
		);

		assert.deepStrictEqual(
			extractCacheUsage({
				usage: {
					prompt_tokens: 2048,
					cached_tokens: 1024,
				},
			}),
			{
				inputTokens: 2048,
				cachedTokens: 1024,
			}
		);

		assert.deepStrictEqual(
			extractCacheUsage({
				usage: {
					completion_tokens: 574,
					prompt_tokens: 1085,
					total_tokens: 1659,
					prompt_tokens_details: {
						cached_tokens: 1081,
					},
				},
			}),
			{
				inputTokens: 1085,
				outputTokens: 574,
				totalTokens: 1659,
				cachedTokens: 1081,
			}
		);

		assert.deepStrictEqual(
			extractCacheUsage({
				usage: {
					input_tokens: 10,
					cache_creation_input_tokens: 4,
					cache_read_input_tokens: 20,
				},
			}),
			{
				inputTokens: 10,
				cacheReadInputTokens: 20,
				cacheCreationInputTokens: 4,
			}
		);

		assert.deepStrictEqual(
			extractCacheUsage({
				usageMetadata: {
					promptTokenCount: 100,
					cachedContentTokenCount: 80,
				},
			}),
			{
				inputTokens: 100,
				cachedContentTokenCount: 80,
			}
		);
	});

	test("records cache usage hit rate across provider shapes", () => {
		logCacheUsage("openai", "gpt-test", {
			usage: {
				prompt_tokens: 2000,
				prompt_tokens_details: {
					cached_tokens: 1500,
				},
			},
		});

		let latest = getLatestCacheUsage("gpt-test");
		assert.strictEqual(latest?.status, "hit");
		assert.strictEqual(latest?.cacheHitTokens, 1500);
		assert.strictEqual(latest?.cacheEligibleTokens, 2000);
		assert.strictEqual(latest?.cacheHitRate, 0.75);

		logCacheUsage("deepseek", "deepseek-test", {
			usage: {
				prompt_cache_hit_tokens: 120,
				prompt_cache_miss_tokens: 30,
			},
		});

		latest = getLatestCacheUsage("deepseek-test");
		assert.strictEqual(latest?.status, "hit");
		assert.strictEqual(latest?.cacheHitTokens, 120);
		assert.strictEqual(latest?.cacheEligibleTokens, 150);
		assert.strictEqual(latest?.cacheHitRate, 0.8);

		logCacheUsage("anthropic", "claude-test", {
			usage: {
				cache_read_input_tokens: 0,
				cache_creation_input_tokens: 400,
			},
		});

		latest = getLatestCacheUsage("claude-test");
		assert.strictEqual(latest?.status, "miss");
		assert.strictEqual(latest?.cacheHitTokens, 0);
		assert.strictEqual(latest?.cacheEligibleTokens, 400);
		assert.strictEqual(latest?.cacheHitRate, 0);
	});

	test("ignores StepFun zero-filled stream usage and records the final usage", () => {
		resetCacheUsageForTests();
		logCacheUsage("openai", "step-5", {
			choices: [{ index: 0, delta: { role: "assistant", content: "Hi" } }],
			usage: {
				prompt_tokens: 0,
				completion_tokens: 0,
				total_tokens: 0,
				prompt_tokens_details: { cached_tokens: 0 },
				completion_tokens_details: { reasoning_tokens: 0 },
			},
		});

		assert.strictEqual(getLatestCacheUsage("step-5"), undefined);

		logCacheUsage("openai", "step-5", {
			choices: [],
			usage: {
				cached_tokens: 3072,
				prompt_tokens: 3113,
				completion_tokens: 45,
				total_tokens: 3158,
				prompt_tokens_details: { cached_tokens: 3072 },
				completion_tokens_details: { reasoning_tokens: 1 },
			},
		});

		const latest = getLatestCacheUsage("step-5");
		assert.strictEqual(latest?.status, "hit");
		assert.strictEqual(latest?.inputTokens, 3113);
		assert.strictEqual(latest?.cacheHitTokens, 3072);
		assert.strictEqual(latest?.cacheEligibleTokens, 3113);
	});

	test("records unavailable telemetry without discarding the last confirmed hit", () => {
		logCacheUsage("azure-foundry", "deepseek-test", {
			usage: {
				prompt_tokens: 47048,
				completion_tokens: 1501,
				total_tokens: 48549,
				prompt_tokens_details: {
					cached_tokens: 46848,
				},
			},
		});
		const confirmedHit = getLatestCacheUsage("deepseek-test");

		logCacheUsage("azure-foundry", "deepseek-test", {
			usage: {
				prompt_tokens: 47540,
				completion_tokens: 889,
				total_tokens: 48429,
				prompt_tokens_details: null,
			},
		});

		const latest = getLatestCacheUsage("deepseek-test");
		assert.strictEqual(latest?.status, "unreported");
		assert.strictEqual(latest?.inputTokens, 47540);
		assert.strictEqual(latest?.cacheHitTokens, undefined);
		assert.strictEqual(getLatestCacheHitUsage("deepseek-test"), confirmedHit);
		assert.strictEqual(confirmedHit?.status, "hit");
		assert.strictEqual(confirmedHit?.cacheHitRate, 46848 / 47048);
	});

	test("preserves Anthropic cache_control message markers", () => {
		const api = new AnthropicApi("claude-sonnet");
		const messages = api.convertMessages(
			[
				{
					role: vscode.LanguageModelChatMessageRole.User,
					name: undefined,
					content: [
						new vscode.LanguageModelTextPart("stable context"),
						new vscode.LanguageModelDataPart(
							new TextEncoder().encode(JSON.stringify({ type: "ephemeral", ttl: "1h" })),
							"cache_control"
						),
					],
				} as unknown as vscode.LanguageModelChatRequestMessage,
			],
			{ includeReasoningInRequest: false }
		);

		const content = messages[0].content as unknown as Array<Record<string, unknown>>;
		assert.deepStrictEqual(content[0].cache_control, {
			type: "ephemeral",
			ttl: "1h",
		});
	});

	test("adds Anthropic cache_control to configured system and tools", () => {
		const api = new AnthropicApi("claude-sonnet");
		api.convertMessages(
			[
				{
					role: 0 as vscode.LanguageModelChatMessageRole,
					name: undefined,
					content: [new vscode.LanguageModelTextPart("system prompt")],
				} as unknown as vscode.LanguageModelChatRequestMessage,
			],
			{ includeReasoningInRequest: false }
		);

		const body = api.prepareRequestBody(
			{
				model: "claude-sonnet",
				messages: [],
				stream: true,
			},
			model({
				id: "claude-sonnet",
				owned_by: "anthropic",
				prompt_cache: {
					anthropic: {
						enabled: true,
						ttl: "1h",
					},
				},
			}),
			{
				requestInitiator: "test",
				tools: [
					{
						name: "get_weather",
						description: "Get weather",
						inputSchema: {
							type: "object",
							properties: {},
						},
					},
				],
				toolMode: vscode.LanguageModelChatToolMode.Auto,
			} as unknown as vscode.ProvideLanguageModelChatResponseOptions
		);

		const system = body.system as unknown as Array<Record<string, unknown>>;
		assert.deepStrictEqual(system[0].cache_control, {
			type: "ephemeral",
			ttl: "1h",
		});
		assert.deepStrictEqual(body.tools?.[0].cache_control, {
			type: "ephemeral",
			ttl: "1h",
		});
	});
});

function model(overrides: Partial<HFModelItem>): HFModelItem {
	return {
		id: "model",
		owned_by: "provider",
		...overrides,
	};
}
