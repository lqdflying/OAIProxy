import { OPENAI_OAUTH_ORIGINATOR } from "./openaiOAuth";
import { XAI_GROK_OAUTH_CLIENT_VERSION } from "./xaiOAuth";

export type ProviderUsageAdapter =
	| "anthropic"
	| "deepseek"
	| "fireworks"
	| "kimi"
	| "litellm"
	| "minimax"
	| "openai"
	| "openai-codex"
	| "stepfun"
	| "xai"
	| "tokenrouter";

export const XAI_GROK_BILLING_ENDPOINT = "https://cli-chat-proxy.grok.com/v1/billing?format=credits";
export const OPENAI_CODEX_USAGE_ENDPOINT = "https://chatgpt.com/backend-api/wham/usage";
export const XAI_GROK_USAGE_CLIENT_MODE = "cli";
export const XAI_GROK_USAGE_CLIENT_VERSION = XAI_GROK_OAUTH_CLIENT_VERSION;
const XAI_GROK_OAUTH_BASE_HOST = "cli-chat-proxy.grok.com";

function isXaiGrokOAuthBaseUrl(baseUrl: string | undefined): boolean {
	if (!baseUrl) {
		return false;
	}
	try {
		const url = new URL(baseUrl);
		return url.protocol === "https:" && url.hostname.toLowerCase() === XAI_GROK_OAUTH_BASE_HOST;
	} catch {
		return false;
	}
}

export interface ProviderUsageResult {
	provider: string;
	adapter: ProviderUsageAdapter;
	checkedAt: string;
	summary: string;
	details: string[];
}

export interface ParsedProviderUsage {
	summary: string;
	details: string[];
}

export interface ProviderUsageRequest {
	provider: string;
	baseUrl?: string;
	apiKey: string;
	targetApiKey?: string;
	accountId?: string;
	confirmDestination?: (origin: string) => Promise<boolean>;
	timeoutMs?: number;
}

export interface FireworksAccount {
	name: string;
	displayName?: string;
}

export interface FireworksServerlessUsage {
	modelName: string;
	promptTokens: number;
	completionTokens: number;
}

const DEEPSEEK_BALANCE_ENDPOINT = "https://api.deepseek.com/user/balance";
const KIMI_BALANCE_ENDPOINT = "https://api.moonshot.ai/v1/users/me/balance";
const KIMI_CN_BALANCE_ENDPOINT = "https://api.moonshot.cn/v1/users/me/balance";
const MINIMAX_TOKEN_PLAN_ENDPOINT = "https://api.minimax.io/v1/token_plan/remains";
const STEPFUN_STEP_PLAN_USAGE_ENDPOINT = "https://api.stepfun.ai/step_plan/v1/usage";
const OPENAI_COSTS_ENDPOINT = "https://api.openai.com/v1/organization/costs";
const ANTHROPIC_COST_REPORT_ENDPOINT = "https://api.anthropic.com/v1/organizations/cost_report";
const ANTHROPIC_ANALYTICS_COST_ENDPOINT = "https://api.anthropic.com/v1/organizations/analytics/cost";
const ANTHROPIC_ANALYTICS_BETA = "analytics-usage-cost-2026-08-24";
const NO_COST_DATA_SUMMARY = "No cost data returned for reported period";
const FIREWORKS_ACCOUNTS_ENDPOINT = "https://api.fireworks.ai/v1/accounts";
const TOKENROUTER_MANAGEMENT_BASE_URL = "https://api.tokenrouter.com";
const DEFAULT_LITELLM_ORIGIN = "https://ai.nube.sh";
const USAGE_REQUEST_TIMEOUT_MS = 30_000;
const USAGE_RESPONSE_MAX_BYTES = 256 * 1024;
const MIMO_USAGE_UNSUPPORTED_REASON =
	"Xiaomi MiMo usage checks are unavailable because Xiaomi only exposes balance/usage through web Console endpoints; no public API-key usage endpoint is documented.";
const ZAI_USAGE_UNSUPPORTED_REASON =
	"Z.AI usage checks are unavailable because Z.AI currently documents API keys and console billing/usage pages, but not a public API-key usage or balance endpoint.";
const AZURE_FOUNDRY_USAGE_UNSUPPORTED_REASON =
	"Azure Foundry usage checks are unavailable with an inference API key; use Azure Monitor or Cost Management with Azure RBAC.";
const OPENAI_COMPATIBLE_USAGE_UNSUPPORTED_REASON =
	"OpenAI Compatible usage checks are unavailable because a generic gateway has no fixed public usage, balance, or cost endpoint; check the gateway's own dashboard or billing API.";
export const TOKENROUTER_DASHBOARD_URL = "https://www.tokenrouter.com/console";

function parseHttpsUrl(value: string | undefined): URL | undefined {
	if (!value) {
		return undefined;
	}
	try {
		const url = new URL(value);
		if (url.protocol !== "https:" || url.username || url.password || url.hash) {
			return undefined;
		}
		return url;
	} catch {
		return undefined;
	}
}

function requireHttpsUrl(value: string, label: string): URL {
	const url = parseHttpsUrl(value);
	if (!url) {
		throw new Error(`${label} must be an absolute HTTPS URL without embedded credentials or fragments.`);
	}
	return url;
}

function hasHostname(value: string | undefined, hostname: string): boolean {
	return parseHttpsUrl(value)?.hostname.toLowerCase() === hostname;
}

function hasHostnameSuffix(value: string | undefined, suffix: string): boolean {
	const hostname = parseHttpsUrl(value)?.hostname.toLowerCase();
	return hostname !== undefined && hostname.endsWith(suffix) && hostname.length > suffix.length;
}

function isOpenAICodexBaseUrl(value: string | undefined): boolean {
	const url = parseHttpsUrl(value);
	return url?.hostname.toLowerCase() === "chatgpt.com" && /^\/backend-api\/codex(?:\/v1)?\/?$/u.test(url.pathname);
}

export function getProviderSecretKey(provider: string): string {
	return `oaicopilot.apiKey.${provider.trim().toLowerCase()}`;
}

export function getProviderUsageSecretKey(provider: string): string {
	return `oaicopilot.usageApiKey.${provider.trim().toLowerCase()}`;
}

export function providerRequiresUsageApiKey(adapter: ProviderUsageAdapter): boolean {
	return adapter === "openai" || adapter === "anthropic" || adapter === "litellm" || adapter === "tokenrouter";
}

export function isMimoProvider(provider: string, baseUrl?: string): boolean {
	const normalizedProvider = provider.trim().toLowerCase();
	const normalizedBaseUrl = (baseUrl ?? "").trim().toLowerCase();
	return (
		normalizedProvider === "mimo" ||
		normalizedProvider === "xiaomi" ||
		normalizedProvider === "xiaomi-mimo" ||
		normalizedProvider === "xiaomimimo" ||
		normalizedBaseUrl.includes("xiaomimimo.com")
	);
}

export function isZaiProvider(provider: string, baseUrl?: string): boolean {
	const normalizedProvider = provider.trim().toLowerCase();
	const normalizedBaseUrl = (baseUrl ?? "").trim().toLowerCase();
	return (
		normalizedProvider === "zai" ||
		normalizedProvider === "z.ai" ||
		normalizedProvider === "zhipu" ||
		normalizedProvider === "zhipuai" ||
		normalizedProvider === "zhipu-ai" ||
		normalizedBaseUrl.includes("api.z.ai") ||
		normalizedBaseUrl.includes("bigmodel.cn")
	);
}

export function isOpenAICompatibleProvider(provider: string): boolean {
	const normalizedProvider = provider.trim().toLowerCase();
	return normalizedProvider === "openai-compatible" || normalizedProvider === "openai-compatible-gateway";
}

export function isTokenRouterProvider(provider: string, baseUrl?: string): boolean {
	const normalizedProvider = provider.trim().toLowerCase();
	return normalizedProvider === "tokenrouter" || hasHostname(baseUrl, "api.tokenrouter.com");
}

export function isAzureFoundryProvider(provider: string, baseUrl?: string): boolean {
	const normalizedProvider = provider.trim().toLowerCase();
	return normalizedProvider === "azure-foundry" || hasHostnameSuffix(baseUrl, ".services.ai.azure.com");
}

export function getProviderUsageUnsupportedReason(provider: string, baseUrl?: string): string | undefined {
	if (isAzureFoundryProvider(provider, baseUrl)) {
		return AZURE_FOUNDRY_USAGE_UNSUPPORTED_REASON;
	}
	if (isMimoProvider(provider, baseUrl)) {
		return MIMO_USAGE_UNSUPPORTED_REASON;
	}
	if (isZaiProvider(provider, baseUrl)) {
		return ZAI_USAGE_UNSUPPORTED_REASON;
	}
	if (isOpenAICompatibleProvider(provider)) {
		return OPENAI_COMPATIBLE_USAGE_UNSUPPORTED_REASON;
	}
	return undefined;
}

export function getProviderUsageAdapter(provider: string, baseUrl?: string): ProviderUsageAdapter | undefined {
	const normalizedProvider = provider.trim().toLowerCase();
	if (isOpenAICompatibleProvider(provider)) {
		// A generic gateway must not inherit another provider's usage adapter just because it
		// happens to proxy the same upstream host.
		return undefined;
	}
	if (normalizedProvider === "xai" && isXaiGrokOAuthBaseUrl(baseUrl)) {
		return "xai";
	}
	if ((normalizedProvider === "openai-oauth" || normalizedProvider === "openai") && isOpenAICodexBaseUrl(baseUrl)) {
		return "openai-codex";
	}

	if (isTokenRouterProvider(provider, baseUrl)) {
		return "tokenrouter";
	}
	if (normalizedProvider === "openai" || hasHostname(baseUrl, "api.openai.com")) {
		return "openai";
	}
	if (normalizedProvider === "deepseek" || hasHostname(baseUrl, "api.deepseek.com")) {
		return "deepseek";
	}
	if (normalizedProvider === "fireworks" || hasHostname(baseUrl, "api.fireworks.ai")) {
		return "fireworks";
	}
	if (
		normalizedProvider === "kimi" ||
		normalizedProvider === "moonshot" ||
		hasHostname(baseUrl, "api.moonshot.ai") ||
		hasHostname(baseUrl, "api.moonshot.cn") ||
		hasHostname(baseUrl, "api.kimi.ai")
	) {
		return "kimi";
	}
	if (
		normalizedProvider === "minimax" ||
		normalizedProvider === "minimax-anthropic" ||
		hasHostname(baseUrl, "api.minimax.io")
	) {
		return "minimax";
	}
	if (
		normalizedProvider === "stepfun" ||
		hasHostname(baseUrl, "api.stepfun.ai") ||
		hasHostname(baseUrl, "api.stepfun.com")
	) {
		return "stepfun";
	}
	if (
		normalizedProvider === "anthropic" ||
		normalizedProvider === "claude" ||
		hasHostname(baseUrl, "api.anthropic.com")
	) {
		return "anthropic";
	}
	if (normalizedProvider === "litellm" || hasHostname(baseUrl, "ai.nube.sh")) {
		return "litellm";
	}

	return undefined;
}

export async function checkProviderUsage(request: ProviderUsageRequest): Promise<ProviderUsageResult> {
	const adapter = getProviderUsageAdapter(request.provider, request.baseUrl);
	if (!adapter) {
		throw new Error(
			getProviderUsageUnsupportedReason(request.provider, request.baseUrl) ??
				`Provider ${request.provider} does not support usage checks yet.`
		);
	}

	let parsed: ParsedProviderUsage;
	if (adapter === "deepseek") {
		parsed = parseDeepSeekBalance(
			await fetchJson(DEEPSEEK_BALANCE_ENDPOINT, "DeepSeek", bearerHeaders(request.apiKey))
		);
	} else if (adapter === "fireworks") {
		parsed = await checkFireworksUsage(request.apiKey);
	} else if (adapter === "kimi") {
		parsed = parseKimiBalance(
			await fetchJson(buildKimiBalanceEndpoint(request.baseUrl), "Kimi", bearerHeaders(request.apiKey))
		);
	} else if (adapter === "minimax") {
		parsed = parseMiniMaxTokenPlan(
			await fetchJson(MINIMAX_TOKEN_PLAN_ENDPOINT, "MiniMax", bearerHeaders(request.apiKey))
		);
	} else if (adapter === "stepfun") {
		parsed = parseStepFunPlanUsage(
			await fetchJson(buildStepFunUsageEndpoint(request.baseUrl), "StepFun", bearerHeaders(request.apiKey))
		);
	} else if (adapter === "openai") {
		parsed = parseOpenAICosts(await fetchJson(buildOpenAICostsEndpoint(), "OpenAI", bearerHeaders(request.apiKey)));
	} else if (adapter === "openai-codex") {
		try {
			parsed = parseOpenAICodexUsage(
				await fetchJson(
					OPENAI_CODEX_USAGE_ENDPOINT,
					"OpenAI Codex",
					openAICodexUsageHeaders(request.apiKey, request.accountId)
				)
			);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			if (/\[(401|403)\]/u.test(message)) {
				throw new Error("OpenAI Codex OAuth session expired or was rejected. Sign in again.");
			}
			if (/\[404\]/u.test(message)) {
				throw new Error("OpenAI Codex quota is unavailable because the compatibility endpoint is not enabled.");
			}
			throw error;
		}
	} else if (adapter === "anthropic") {
		parsed = await checkAnthropicUsage(request.apiKey);
	} else if (adapter === "tokenrouter") {
		parsed = parseTokenRouterWallet(
			await fetchJson(buildTokenRouterWalletEndpoint(request.baseUrl), "TokenRouter", bearerHeaders(request.apiKey))
		);
	} else if (adapter === "xai") {
		parsed = parseXaiGrokUsage(await fetchJson(XAI_GROK_BILLING_ENDPOINT, "xAI/Grok", xaiGrokUsageHeaders(request.apiKey)));
	} else {
		if (!request.targetApiKey) {
			throw new Error(
				"LiteLLM usage checks require the provider API key to inspect plus a separate master/admin Usage Key."
			);
		}
		const endpoint = buildLiteLLMKeyInfoEndpoint(request.baseUrl, request.targetApiKey);
		const endpointUrl = new URL(endpoint);
		if (endpointUrl.origin !== DEFAULT_LITELLM_ORIGIN) {
			if (!request.confirmDestination) {
				throw new Error(
					`LiteLLM usage checks require confirmation before sending usage credentials to ${endpointUrl.origin}.`
				);
			}
			if (!(await request.confirmDestination(endpointUrl.origin))) {
				throw new Error(`LiteLLM usage check cancelled for ${endpointUrl.origin}.`);
			}
		}
		parsed = parseLiteLLMKeyInfo(
			await fetchJson(
				endpoint,
				"LiteLLM",
				bearerHeaders(request.apiKey),
				{ timeoutMs: request.timeoutMs }
			)
		);
	}

	return {
		provider: request.provider,
		adapter,
		checkedAt: new Date().toISOString(),
		summary: parsed.summary,
		details: parsed.details,
	};
}

export function buildTokenRouterWalletEndpoint(_baseUrl?: string): string {
	return `${TOKENROUTER_MANAGEMENT_BASE_URL}/api/management/self/wallet`;
}

export function buildKimiBalanceEndpoint(baseUrl?: string): string {
	return hasHostname(baseUrl, "api.moonshot.cn") ? KIMI_CN_BALANCE_ENDPOINT : KIMI_BALANCE_ENDPOINT;
}

export function buildStepFunUsageEndpoint(baseUrl?: string): string {
	const url = parseHttpsUrl(baseUrl);
	// The key is only ever sent to a StepFun host; anything else falls back to the preset's Step Plan endpoint.
	if (!url || (url.hostname !== "api.stepfun.ai" && url.hostname !== "api.stepfun.com")) {
		return STEPFUN_STEP_PLAN_USAGE_ENDPOINT;
	}
	return `${url.origin}/step_plan/v1/usage`;
}

export function parseDeepSeekBalance(payload: unknown): ParsedProviderUsage {
	const obj = asRecord(payload, "DeepSeek balance response");
	const balanceInfos = asArray(obj.balance_infos, "DeepSeek balance_infos");
	if (balanceInfos.length === 0) {
		throw new Error("DeepSeek balance response did not include any balance entries.");
	}

	const isAvailable = obj.is_available === true;
	const balances = balanceInfos.map((item) => {
		const balance = asRecord(item, "DeepSeek balance entry");
		const currency = asString(balance.currency, "DeepSeek currency");
		const totalBalance = asString(balance.total_balance, "DeepSeek total_balance");
		const grantedBalance = asString(balance.granted_balance, "DeepSeek granted_balance");
		const toppedUpBalance = asString(balance.topped_up_balance, "DeepSeek topped_up_balance");
		return {
			currency,
			totalBalance,
			grantedBalance,
			toppedUpBalance,
		};
	});

	const balanceSummary = balances
		.map(
			(balance) =>
				`${balance.currency} ${balance.totalBalance} available (grant ${balance.grantedBalance}, top-up ${balance.toppedUpBalance})`
		)
		.join("; ");
	const availability = isAvailable ? "available for API calls" : "not available for API calls";

	return {
		summary: `${balanceSummary} - ${availability}`,
		details: [
			`Available for API calls: ${isAvailable ? "yes" : "no"}`,
			...balances.map(
				(balance) =>
					`${balance.currency}: total ${balance.totalBalance}, grant ${balance.grantedBalance}, top-up ${balance.toppedUpBalance}`
			),
		],
	};
}

export function parseTokenRouterWallet(payload: unknown): ParsedProviderUsage {
	const obj = asRecord(payload, "TokenRouter wallet response");
	if (obj.success === false) {
		const message = optionalString(obj.message) ?? "unknown error";
		throw new Error(`TokenRouter wallet check failed: ${message}.`);
	}

	const data = asRecord(obj.data, "TokenRouter wallet data");
	const topUpBalance = asNumber(data.topUpBalance, "TokenRouter topUpBalance");
	const voucherEfficientAmount = asNumber(
		data.voucherEfficientAmount,
		"TokenRouter voucherEfficientAmount"
	);
	const toppedUpSpent = asNumber(data.toppedUpSpent, "TokenRouter toppedUpSpent");
	const voucherSpent = asNumber(data.voucherSpent, "TokenRouter voucherSpent");
	const totalRemaining = topUpBalance + voucherEfficientAmount;

	return {
		summary: `${formatDecimal(totalRemaining)} credits remaining (top-up ${formatDecimal(
			topUpBalance
		)}, voucher ${formatDecimal(voucherEfficientAmount)})`,
		details: [
			"Source: TokenRouter Management API self wallet endpoint.",
			`Remaining topped-up balance: ${formatDecimal(topUpBalance)}`,
			`Valid voucher balance: ${formatDecimal(voucherEfficientAmount)}`,
			`Total remaining credits: ${formatDecimal(totalRemaining)}`,
			`Topped-up spent: ${formatDecimal(toppedUpSpent)}`,
			`Voucher spent: ${formatDecimal(voucherSpent)}`,
		],
	};
}

export function parseXaiGrokUsage(payload: unknown): ParsedProviderUsage {
	const obj = asRecord(payload, "xAI/Grok billing response");
	const config = asRecord(obj.config, "xAI/Grok billing config");
	const currentPeriodValue = config.currentPeriod ?? config.current_period;
	const currentPeriod =
		currentPeriodValue && typeof currentPeriodValue === "object" && !Array.isArray(currentPeriodValue)
			? (currentPeriodValue as Record<string, unknown>)
			: {};
	const periodType = optionalString(currentPeriod.type) ?? "";
	const rawPercent = config.creditUsagePercent ?? config.credit_usage_percent;
	const explicitPercent = parseXaiValue(rawPercent);
	const used = parseXaiValue(config.used);
	const limit = parseXaiValue(config.monthlyLimit ?? config.monthly_limit);
	const usagePercent =
		explicitPercent !== undefined
			? explicitPercent
			: used !== undefined && limit !== undefined && limit > 0
				? (used / limit) * 100
				: undefined;
	if (usagePercent === undefined || !Number.isFinite(usagePercent) || usagePercent < 0 || usagePercent > 100) {
		return {
			summary: "Weekly credit usage unavailable",
			details: [
				"Source: xAI Grok subscription billing endpoint.",
				"The billing response did not include an explicit weekly credit usage percentage.",
			],
		};
	}

	const label = periodType.endsWith("WEEKLY") ? "Weekly" : periodType.endsWith("MONTHLY") ? "Monthly" : "Usage";
	const remainingPercent = Math.max(100 - usagePercent, 0);
	const periodEnd = optionalString(currentPeriod.end) ?? optionalString(config.billingPeriodEnd ?? config.billing_period_end);
	const resetText = periodEnd ? ", resets " + periodEnd : "";
	const plan = optionalString(obj.subscription_tier) ?? optionalString(obj.subscriptionTier);
	const prepaidBalance = parseXaiValue(config.prepaidBalance ?? config.prepaid_balance);
	const details = [
		"Source: xAI Grok subscription billing endpoint.",
		...(plan ? ["Plan: " + plan] : []),
		label + " credit remaining: " + trimFixed(remainingPercent, 1) + "%",
		label + " credit used: " + trimFixed(usagePercent, 1) + "%",
		...(periodEnd ? [label + " period ends: " + periodEnd] : []),
		...(prepaidBalance !== undefined ? ["Prepaid balance: USD " + formatDecimal(prepaidBalance / 100)] : []),
	];
	return {
		summary:
			label +
			" credit remaining: " +
			trimFixed(remainingPercent, 1) +
			"% (" +
			trimFixed(usagePercent, 1) +
			"% used)" +
			resetText,
		details,
	};
}

export function parseOpenAICodexUsage(payload: unknown): ParsedProviderUsage {
	const obj = asRecord(payload, "OpenAI Codex usage response");
	const rateLimit = optionalRecord(obj.rate_limit ?? obj.rateLimit);
	const primary = optionalRecord(rateLimit?.primary_window ?? rateLimit?.primaryWindow);
	const secondary = optionalRecord(rateLimit?.secondary_window ?? rateLimit?.secondaryWindow);
	const windows: string[] = [];
	for (const [label, window] of [["Primary", primary], ["Secondary", secondary]] as const) {
		if (!window) {
			continue;
		}
		const limitSeconds = optionalNumber(window.limit_window_seconds ?? window.limitWindowSeconds, "Codex limit window") ?? (label === "Primary" ? 3 * 3600 : 24 * 3600);
		const usedPercent = optionalNumber(window.used_percent ?? window.usedPercent, "Codex used percent");
		const resetAt = optionalNumber(window.reset_at ?? window.resetAt, "Codex reset time");
		const hours = Math.max(1, Math.round(limitSeconds / 3600));
		const duration = hours >= 168 ? "Week" : `${hours}h`;
		windows.push(
			`${label} ${duration}: ${usedPercent !== undefined ? trimFixed(Math.max(0, Math.min(100, usedPercent)), 1) + "% used" : "usage unavailable"}${resetAt !== undefined ? `, resets ${new Date(resetAt * 1000).toISOString()}` : ""}`
		);
	}
	const plan = optionalString(obj.plan_type ?? obj.planType);
	const credits = optionalRecord(obj.credits);
	const balance = credits ? parseXaiValue(credits.balance) : undefined;
	const details = [
		"Source: OpenAI Codex OAuth quota compatibility endpoint.",
		...(plan ? [`Plan: ${plan}`] : []),
		...(windows.length > 0 ? windows : ["No quota windows returned."]),
		...(balance !== undefined ? [`Credits balance: ${formatDecimal(balance)}`] : []),
	];
	return {
		summary: windows.length > 0 ? windows.join("; ") : balance !== undefined ? `Credits balance: ${formatDecimal(balance)}` : "Codex quota unavailable",
		details,
	};
}

export function parseKimiBalance(payload: unknown): ParsedProviderUsage {
	const obj = asRecord(payload, "Kimi balance response");
	if (obj.status === false) {
		throw new Error(`Kimi balance check failed${typeof obj.scode === "string" ? ` (${obj.scode})` : ""}.`);
	}

	const data = asRecord(obj.data, "Kimi balance data");
	const availableBalance = asNumber(data.available_balance, "Kimi available_balance");
	const voucherBalance = asNumber(data.voucher_balance, "Kimi voucher_balance");
	const cashBalance = asNumber(data.cash_balance, "Kimi cash_balance");

	return {
		summary: `${formatDecimal(availableBalance)} available (cash ${formatDecimal(cashBalance)}, voucher ${formatDecimal(voucherBalance)})`,
		details: [
			`Available balance: ${formatDecimal(availableBalance)}`,
			`Cash balance: ${formatDecimal(cashBalance)}`,
			`Voucher balance: ${formatDecimal(voucherBalance)}`,
		],
	};
}

export function parseFireworksAccounts(payload: unknown): {
	accounts: FireworksAccount[];
	nextPageToken?: string;
} {
	const obj = asRecord(payload, "Fireworks accounts response");
	const accounts = asArray(obj.accounts, "Fireworks accounts").map((item) => {
		const account = asRecord(item, "Fireworks account");
		const name = asString(account.name, "Fireworks account name");
		const displayName = optionalString(account.displayName);
		return displayName ? { name, displayName } : { name };
	});
	return {
		accounts,
		nextPageToken: optionalString(obj.nextPageToken),
	};
}

export function parseFireworksBillingUsage(payload: unknown): FireworksServerlessUsage[] {
	const obj = asRecord(payload, "Fireworks billing usage response");
	if (obj.serverlessCosts === undefined) {
		return [];
	}

	return asArray(obj.serverlessCosts, "Fireworks serverlessCosts").map((item) => {
		const usage = asRecord(item, "Fireworks serverless usage entry");
		const group = usage.group === undefined ? undefined : asRecord(usage.group, "Fireworks usage group");
		const modelName = optionalString(group?.model_name) ?? optionalString(usage.modelName) ?? "Unknown model";
		return {
			modelName,
			promptTokens: asNumber(usage.promptTokens, "Fireworks promptTokens"),
			completionTokens: asNumber(usage.completionTokens, "Fireworks completionTokens"),
		};
	});
}

export function buildFireworksBillingUsageEndpoint(accountName: string, now = new Date()): string {
	const accountId = accountName.trim().replace(/^accounts\//, "");
	if (!accountId) {
		throw new Error("Fireworks usage checks require a valid account name.");
	}
	const { start, end } = getMonthToDateRange(now);
	const params = new URLSearchParams({
		startTime: start.toISOString(),
		endTime: end.toISOString(),
		usageType: "SERVERLESS",
		groupBy: "model_name",
	});
	return `https://api.fireworks.ai/v1/accounts/${encodeURIComponent(accountId)}/billingUsage?${params.toString()}`;
}

export function parseMiniMaxTokenPlan(payload: unknown): ParsedProviderUsage {
	const obj = asRecord(payload, "MiniMax Token Plan response");
	if (obj.base_resp !== undefined) {
		const baseResp = asRecord(obj.base_resp, "MiniMax base_resp");
		const statusCode = optionalNumber(baseResp.status_code, "MiniMax status_code");
		if (statusCode !== undefined && statusCode !== 0) {
			const statusMessage = typeof baseResp.status_msg === "string" ? baseResp.status_msg : "unknown error";
			throw new Error(`MiniMax Token Plan check failed: ${statusMessage} (${statusCode}).`);
		}
	}

	const modelRemains = asArray(obj.model_remains, "MiniMax model_remains");
	if (modelRemains.length === 0) {
		throw new Error("MiniMax Token Plan response did not include any quota entries.");
	}

	const rows = modelRemains.map((item) => {
		const model = asRecord(item, "MiniMax quota entry");
		const modelName = asString(model.model_name, "MiniMax model_name");
		const total = asNumber(model.current_interval_total_count, "MiniMax current_interval_total_count");
		const reported = asNumber(model.current_interval_usage_count, "MiniMax current_interval_usage_count");
		const status = optionalNumber(model.current_interval_status, "MiniMax current_interval_status");
		const weeklyTotal = optionalNumber(model.current_weekly_total_count, "MiniMax current_weekly_total_count") ?? 0;
		const weeklyReported = optionalNumber(model.current_weekly_usage_count, "MiniMax current_weekly_usage_count") ?? 0;
		const weeklyStatus = optionalNumber(model.current_weekly_status, "MiniMax current_weekly_status");

		// MiniMax reports a model outside the plan as unlimited in both windows with zero totals.
		if (total === 0 && weeklyTotal === 0 && status === 3 && weeklyStatus === 3) {
			const text = `${modelName}: not in plan`;
			return { inPlan: false, summary: text, details: [text] };
		}

		const interval = formatMiniMaxQuotaWindow(
			total,
			reported,
			optionalNumber(model.current_interval_remaining_percent, "MiniMax current_interval_remaining_percent"),
			status,
			optionalNumber(model.remains_time, "MiniMax remains_time")
		);
		const weekly = formatMiniMaxQuotaWindow(
			weeklyTotal,
			weeklyReported,
			optionalNumber(model.current_weekly_remaining_percent, "MiniMax current_weekly_remaining_percent"),
			weeklyStatus,
			optionalNumber(model.weekly_remains_time, "MiniMax weekly_remains_time")
		);
		const startMs = optionalNumber(model.start_time, "MiniMax start_time");
		const endMs = optionalNumber(model.end_time, "MiniMax end_time");
		const windowHours = startMs !== undefined && endMs !== undefined ? Math.round((endMs - startMs) / 3_600_000) : 0;
		const windowLabel = windowHours < 1 ? "" : windowHours % 24 === 0 ? ` ${windowHours / 24}d` : ` ${windowHours}h`;
		const details = [
			...(interval ? [`${modelName}${windowLabel}: ${interval}`] : []),
			...(weekly ? [`${modelName} weekly: ${weekly}`] : []),
		];
		if (details.length === 0) {
			details.push(`${modelName}: no quota reported`);
		}

		return {
			inPlan: true,
			summary: interval && weekly ? `${details[0]}; weekly: ${weekly}` : details[0],
			details,
		};
	});

	const inPlan = rows.filter((row) => row.inPlan);
	const first = inPlan[0] ?? rows[0];

	return {
		summary: inPlan.length > 1 ? `${first.summary}; +${inPlan.length - 1} more` : first.summary,
		details: rows.flatMap((row) => row.details),
	};
}

/**
 * Describes one MiniMax quota window. Plan keys return `*_remaining_percent`, often with zero counts, and status 3
 * for an unlimited window; older responses return counts only. Field meanings follow MiniMax's CLI:
 * https://github.com/MiniMax-AI/cli/blob/main/src/output/quota-table.ts
 */
function formatMiniMaxQuotaWindow(
	total: number,
	reported: number,
	remainingPercent: number | undefined,
	status: number | undefined,
	resetMs: number | undefined
): string | undefined {
	if (status === 3) {
		return "unlimited";
	}

	let remaining: number | undefined;
	if (remainingPercent === undefined) {
		remaining = total > 0 ? Math.max(total - reported, 0) : undefined;
	} else if (total > 0 && reported >= 0 && reported <= total) {
		// The count is the used amount in some responses and the remaining amount in others, so keep only a
		// reading that the percent confirms.
		const distance = (value: number) => Math.abs((value / total) * 100 - remainingPercent);
		const closest = distance(total - reported) <= distance(reported) ? total - reported : reported;
		remaining = distance(closest) <= 1 ? closest : undefined;
	}

	const reset = resetMs !== undefined ? `, resets in ${formatDuration(resetMs)}` : "";
	if (remaining !== undefined) {
		return `${formatCount(remaining)} left / ${formatCount(total)} (${formatPercent(total - remaining, total)} used)${reset}`;
	}
	return remainingPercent !== undefined
		? `${trimFixed(Math.max(0, Math.min(100, remainingPercent)), 1)}% left${reset}`
		: undefined;
}

export function parseStepFunPlanUsage(payload: unknown): ParsedProviderUsage {
	const obj = asRecord(payload, "StepFun Step Plan usage response");
	const quota = asRecord(obj.quota, "StepFun Step Plan quota");
	const plan = optionalRecord(obj.plan);
	const planName = optionalString(plan?.name);
	const subscriptionExpiresAt = formatTimestampMs(optionalRecord(plan?.subscription)?.expires_at_ms);
	const reason = optionalString(quota.reason);
	const blocked = quota.allowed === false;
	// The response for an account without a plan is undocumented, so missing buckets are reported rather than rejected.
	const buckets =
		quota.credit_buckets === undefined || quota.credit_buckets === null
			? []
			: asArray(quota.credit_buckets, "StepFun credit_buckets");

	const rows = buckets.map((item) => {
		const bucket = asRecord(item, "StepFun credit bucket");
		const type = optionalString(bucket.type) ?? "credit";
		const total = asNumber(bucket.total, "StepFun credit bucket total");
		const remaining = asNumber(bucket.remaining, "StepFun credit bucket remaining");
		const usedPercent = optionalNumber(bucket.used_percent, "StepFun credit bucket used_percent");
		const used = usedPercent !== undefined ? `${trimFixed(usedPercent, 1)}%` : formatPercent(total - remaining, total);
		const resetsAt = formatTimestampMs(bucket.resets_at_ms);
		const expiresAt = formatTimestampMs(bucket.expires_at_ms);
		const quotaText = `${formatCredits(remaining)} of ${formatCredits(total)} Credits remaining (${used} used)`;
		return {
			quotaText,
			detail: `${type} bucket: ${quotaText}${resetsAt ? `, resets ${resetsAt}` : ""}${
				expiresAt ? `, expires ${expiresAt}` : ""
			}`,
		};
	});

	const label = planName ? `Step Plan ${planName}` : "Step Plan";
	let summary =
		rows.length === 0
			? `No Step Plan quota reported${reason ? ` (${reason})` : ""}`
			: `${label}: ${rows[0].quotaText}${rows.length > 1 ? `; +${rows.length - 1} more` : ""}`;
	if (blocked && rows.length > 0) {
		summary += `; calls blocked${reason ? `: ${reason}` : ""}`;
	}

	return {
		summary,
		details: [
			...(planName ? [`Plan: ${planName}`] : []),
			...(rows.length > 0 ? rows.map((row) => row.detail) : ["No credit buckets returned."]),
			...(subscriptionExpiresAt ? [`Subscription expires: ${subscriptionExpiresAt}`] : []),
			...(blocked ? [`Calls blocked: ${reason ?? "no reason reported"}`] : []),
		],
	};
}

export function parseOpenAICosts(payload: unknown): ParsedProviderUsage {
	const obj = asRecord(payload, "OpenAI costs response");
	const buckets = asArray(obj.data, "OpenAI costs data");
	const totals = new Map<string, number>();
	const lineTotals = new Map<string, Map<string, number>>();

	for (const bucketItem of buckets) {
		const bucket = asRecord(bucketItem, "OpenAI costs bucket");
		const results = asArray(bucket.results, "OpenAI costs results");
		for (const resultItem of results) {
			const result = asRecord(resultItem, "OpenAI costs result");
			const amount = asRecord(result.amount, "OpenAI costs amount");
			const currency = asString(amount.currency, "OpenAI costs currency").toUpperCase();
			const value = asNumber(amount.value, "OpenAI costs value");
			const lineItem =
				typeof result.line_item === "string" && result.line_item.trim() ? result.line_item : "Ungrouped costs";
			addCurrencyTotal(totals, currency, value);
			addBreakdownTotal(lineTotals, lineItem, currency, value);
		}
	}

	return {
		summary: formatCostSummary(totals),
		details: [
			"Source: OpenAI organization costs API.",
			"Remaining credit balance: not exposed by the OpenAI usage/cost API.",
			...formatBreakdownTotals(lineTotals),
		],
	};
}

/**
 * Reads Anthropic cost from the Usage and Cost Analytics API, falling back to the legacy cost
 * report when the analytics export has no rows for the range yet.
 *
 * The analytics export refreshes roughly every four hours, while the legacy report refreshes in
 * minutes. The fallback keeps a fresh spend check working while the current API is preferred
 * whenever it has data.
 */
async function checkAnthropicUsage(apiKey: string): Promise<ParsedProviderUsage> {
	let analytics: ParsedProviderUsage | undefined;
	let analyticsFailure: string | undefined;
	try {
		analytics = parseAnthropicAnalyticsCost(
			await fetchJson(
				buildAnthropicAnalyticsCostEndpoint(),
				"Anthropic",
				anthropicAdminHeaders(apiKey, ANTHROPIC_ANALYTICS_BETA)
			)
		);
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		analyticsFailure = message.length > 300 ? `${message.slice(0, 300)}…` : message;
	}

	if (analytics && analytics.summary !== NO_COST_DATA_SUMMARY) {
		return analytics;
	}

	const legacy = parseAnthropicCostReport(
		await fetchJson(buildAnthropicCostReportEndpoint(), "Anthropic", anthropicAdminHeaders(apiKey))
	);
	return {
		summary: legacy.summary,
		details: [
			analyticsFailure
				? `Analytics export unavailable (${analyticsFailure}); using the legacy cost report.`
				: "Analytics export returned no cost rows yet; using the legacy cost report.",
			...legacy.details,
		],
	};
}

export function parseAnthropicAnalyticsCost(payload: unknown): ParsedProviderUsage {
	const obj = asRecord(payload, "Anthropic analytics cost response");
	const rows = asArray(obj.data, "Anthropic analytics cost data");
	const totals = new Map<string, number>();
	const modelTotals = new Map<string, Map<string, number>>();

	for (const rowItem of rows) {
		const row = asRecord(rowItem, "Anthropic analytics cost row");
		const cost = asRecord(row.cost, "Anthropic analytics cost");
		const currency = optionalString(cost.currency)?.toUpperCase() ?? "USD";
		const value = asNumber(cost.amount, "Anthropic analytics cost amount") / 100;
		const group = row.group === undefined ? {} : asRecord(row.group, "Anthropic analytics cost group");
		const model = optionalString(group.model) ?? "Unattributed";
		addCurrencyTotal(totals, currency, value);
		addBreakdownTotal(modelTotals, model, currency, value);
	}

	const refreshedAt = optionalString(obj.data_refreshed_at);
	return {
		summary: formatCostSummary(totals),
		details: [
			"Source: Anthropic Usage and Cost Analytics API.",
			"Amounts converted from fractional cents (post-discount, pre-credit).",
			refreshedAt ? `Data refreshed at ${refreshedAt}.` : "Analytics export has no data for the reported range.",
			"Remaining credit balance: not exposed by the Anthropic usage/cost API.",
			...formatBreakdownTotals(modelTotals),
		],
	};
}

export function parseAnthropicCostReport(payload: unknown): ParsedProviderUsage {
	const obj = asRecord(payload, "Anthropic cost report response");
	const buckets = asArray(obj.data, "Anthropic cost report data");
	const totals = new Map<string, number>();
	const descriptionTotals = new Map<string, Map<string, number>>();

	for (const bucketItem of buckets) {
		const bucket = asRecord(bucketItem, "Anthropic cost report bucket");
		const results = asArray(bucket.results, "Anthropic cost report results");
		for (const resultItem of results) {
			const result = asRecord(resultItem, "Anthropic cost report result");
			const currency = asString(result.currency, "Anthropic cost report currency").toUpperCase();
			const value = asNumber(result.amount, "Anthropic cost report amount") / 100;
			const description =
				typeof result.description === "string" && result.description.trim()
					? result.description
					: typeof result.cost_type === "string" && result.cost_type.trim()
						? result.cost_type
						: "Ungrouped costs";
			addCurrencyTotal(totals, currency, value);
			addBreakdownTotal(descriptionTotals, description, currency, value);
		}
	}

	return {
		summary: formatCostSummary(totals),
		details: [
			"Source: Anthropic cost report API.",
			"Amounts converted from Anthropic minor currency units.",
			"Remaining credit balance: not exposed by the Anthropic usage/cost API.",
			...formatBreakdownTotals(descriptionTotals),
		],
	};
}

export function parseLiteLLMKeyInfo(payload: unknown): ParsedProviderUsage {
	const obj = asRecord(payload, "LiteLLM key info response");
	const info = obj.info !== undefined ? asRecord(obj.info, "LiteLLM key info") : obj;
	const alias = optionalString(info.key_alias) ?? optionalString(info.alias) ?? "virtual key";
	const spend =
		optionalNumber(info.spend, "LiteLLM spend") ?? optionalNumber(info.total_spend, "LiteLLM total_spend") ?? 0;
	const maxBudget =
		optionalNumber(info.max_budget, "LiteLLM max_budget") ??
		optionalNumber(info.budget, "LiteLLM budget") ??
		optionalNumber(info.soft_budget, "LiteLLM soft_budget");
	const remainingBudget =
		optionalNumber(info.remaining_budget, "LiteLLM remaining_budget") ??
		(maxBudget !== undefined ? Math.max(maxBudget - spend, 0) : undefined);
	const budgetDuration = optionalString(info.budget_duration);
	const models = Array.isArray(info.models) ? info.models.map((item) => String(item)).filter(Boolean) : [];

	const summary =
		remainingBudget !== undefined && maxBudget !== undefined
			? `${formatMoney(remainingBudget, "USD")} remaining / ${formatMoney(maxBudget, "USD")} budget (${formatMoney(
					spend,
					"USD"
				)} spent)`
			: `${formatMoney(spend, "USD")} spent`;
	const details = [`Key: ${alias}`, `Spend: ${formatMoney(spend, "USD")}`];
	if (maxBudget !== undefined) {
		details.push(`Budget: ${formatMoney(maxBudget, "USD")}`);
	}
	if (remainingBudget !== undefined) {
		details.push(`Remaining: ${formatMoney(remainingBudget, "USD")}`);
	}
	if (budgetDuration) {
		details.push(`Budget duration: ${budgetDuration}`);
	}
	if (models.length > 0) {
		details.push(`Models: ${models.join(", ")}`);
	}

	return { summary, details };
}

export function formatProviderUsageResult(result: ProviderUsageResult): string {
	return [
		`Provider: ${result.provider}`,
		`Type: ${result.adapter}`,
		`Checked: ${result.checkedAt}`,
		"",
		...result.details,
	].join("\n");
}

export function formatDuration(ms: number): string {
	if (!Number.isFinite(ms) || ms <= 0) {
		return "now";
	}

	const totalSeconds = Math.ceil(ms / 1000);
	const days = Math.floor(totalSeconds / 86400);
	const hours = Math.floor((totalSeconds % 86400) / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;

	if (days > 0) {
		return `${days}d ${hours}h`;
	}
	if (hours > 0) {
		return `${hours}h ${minutes}m`;
	}
	if (minutes > 0) {
		return `${minutes}m ${seconds}s`;
	}
	return `${seconds}s`;
}

function formatCount(value: number): string {
	if (value >= 1_000_000_000) {
		return `${trimFixed(value / 1_000_000_000)}B`;
	}
	if (value >= 1_000_000) {
		return `${trimFixed(value / 1_000_000)}M`;
	}
	if (value >= 1_000) {
		return `${trimFixed(value / 1_000)}K`;
	}
	return value.toLocaleString();
}

async function checkFireworksUsage(apiKey: string): Promise<ParsedProviderUsage> {
	const accounts = await fetchFireworksAccounts(apiKey);
	if (accounts.length === 0) {
		throw new Error("Fireworks account discovery did not return any accessible accounts.");
	}

	let promptTokens = 0;
	let completionTokens = 0;
	const details = [
		"Source: Fireworks account billing usage API.",
		"Rated cost totals are not exposed by this HTTP endpoint; values below are month-to-date serverless tokens.",
	];

	for (const account of accounts) {
		const payload = await fetchJson(
			buildFireworksBillingUsageEndpoint(account.name),
			"Fireworks",
			bearerHeaders(apiKey)
		);
		const entries = parseFireworksBillingUsage(payload);
		const label = account.displayName ? `${account.displayName} (${account.name})` : account.name;
		if (entries.length === 0) {
			details.push(`${label}: no serverless token usage returned.`);
			continue;
		}

		for (const entry of entries) {
			promptTokens += entry.promptTokens;
			completionTokens += entry.completionTokens;
			details.push(
				`${label} · ${entry.modelName}: ${formatCount(entry.promptTokens)} input, ${formatCount(entry.completionTokens)} output`
			);
		}
	}

	const totalTokens = promptTokens + completionTokens;
	const accountLabel = `${accounts.length} account${accounts.length === 1 ? "" : "s"}`;
	return {
		summary:
			totalTokens > 0
				? `${formatCount(promptTokens)} input + ${formatCount(completionTokens)} output tokens month-to-date across ${accountLabel}`
				: `No serverless token usage returned month-to-date across ${accountLabel}`,
		details,
	};
}

async function fetchFireworksAccounts(apiKey: string): Promise<FireworksAccount[]> {
	const accounts: FireworksAccount[] = [];
	let pageToken: string | undefined;
	const seenPageTokens = new Set<string>();

	do {
		const params = new URLSearchParams({ pageSize: "200" });
		if (pageToken) {
			params.set("pageToken", pageToken);
		}
		const payload = await fetchJson(
			`${FIREWORKS_ACCOUNTS_ENDPOINT}?${params.toString()}`,
			"Fireworks",
			bearerHeaders(apiKey)
		);
		const page = parseFireworksAccounts(payload);
		accounts.push(...page.accounts);
		pageToken = page.nextPageToken;
		if (pageToken) {
			if (seenPageTokens.has(pageToken)) {
				throw new Error("Fireworks account discovery returned a repeated page token.");
			}
			seenPageTokens.add(pageToken);
		}
	} while (pageToken);

	return accounts;
}

function formatDecimal(value: number): string {
	return trimFixed(value, 5);
}

function formatMoney(value: number, currency: string): string {
	return `${currency.toUpperCase()} ${formatDecimal(value)}`;
}

function addCurrencyTotal(totals: Map<string, number>, currency: string, value: number): void {
	totals.set(currency, (totals.get(currency) ?? 0) + value);
}

function addBreakdownTotal(
	totals: Map<string, Map<string, number>>,
	label: string,
	currency: string,
	value: number
): void {
	let currencyTotals = totals.get(label);
	if (!currencyTotals) {
		currencyTotals = new Map<string, number>();
		totals.set(label, currencyTotals);
	}
	addCurrencyTotal(currencyTotals, currency, value);
}

function formatCurrencyTotals(totals: Map<string, number>): string {
	if (totals.size === 0) {
		return "No cost data";
	}
	return Array.from(totals.entries())
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([currency, value]) => formatMoney(value, currency))
		.join("; ");
}

function formatCostSummary(totals: Map<string, number>): string {
	if (totals.size === 0) {
		return NO_COST_DATA_SUMMARY;
	}
	return `${formatCurrencyTotals(totals)} spent in reported period (remaining credit not exposed)`;
}

function formatBreakdownTotals(totals: Map<string, Map<string, number>>): string[] {
	if (totals.size === 0) {
		return ["Breakdown: no cost items returned."];
	}

	return Array.from(totals.entries())
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([label, currencyTotals]) => `${label}: ${formatCurrencyTotals(currencyTotals)}`);
}

function formatPercent(used: number, total: number): string {
	if (!Number.isFinite(total) || total <= 0) {
		return "0%";
	}
	return `${trimFixed(Math.min((used / total) * 100, 100), 1)}%`;
}

function trimFixed(value: number, digits = 1): string {
	const fixed = value.toFixed(digits);
	return fixed.replace(/\.?0+$/, "");
}

function formatCredits(value: number): string {
	return value.toLocaleString("en-US");
}

function formatTimestampMs(value: unknown): string | undefined {
	return typeof value === "number" && Number.isFinite(value) ? new Date(value).toISOString() : undefined;
}

function bearerHeaders(apiKey: string): Record<string, string> {
	return {
		Accept: "application/json",
		Authorization: `Bearer ${apiKey}`,
		"Content-Type": "application/json",
	};
}

function xaiGrokUsageHeaders(apiKey: string): Record<string, string> {
	return {
		...bearerHeaders(apiKey),
		"x-grok-client-mode": XAI_GROK_USAGE_CLIENT_MODE,
		"x-grok-client-version": XAI_GROK_USAGE_CLIENT_VERSION,
	};
}

function openAICodexUsageHeaders(apiKey: string, accountId?: string): Record<string, string> {
	return {
		...bearerHeaders(apiKey),
		originator: OPENAI_OAUTH_ORIGINATOR,
		version: "oaiproxy",
		"User-Agent": "oaiproxy",
		...(accountId ? { "ChatGPT-Account-Id": accountId } : {}),
	};
}

function anthropicAdminHeaders(apiKey: string, beta?: string): Record<string, string> {
	const headers: Record<string, string> = {
		Accept: "application/json",
		"anthropic-version": "2023-06-01",
		"Content-Type": "application/json",
		"x-api-key": apiKey,
	};
	if (beta) {
		headers["anthropic-beta"] = beta;
	}
	return headers;
}

function buildOpenAICostsEndpoint(): string {
	const { start, end } = getMonthToDateRange();
	const params = new URLSearchParams({
		start_time: String(Math.floor(start.getTime() / 1000)),
		end_time: String(Math.ceil(end.getTime() / 1000)),
		bucket_width: "1d",
		limit: "31",
	});
	params.append("group_by", "line_item");
	return `${OPENAI_COSTS_ENDPOINT}?${params.toString()}`;
}

export function buildAnthropicAnalyticsCostEndpoint(now = new Date()): string {
	const { start } = getMonthToDateRange(now);
	const params = new URLSearchParams({
		starting_at: toRfc3339(start),
		limit: "1000",
	});
	params.append("group_by[]", "model");
	return `${ANTHROPIC_ANALYTICS_COST_ENDPOINT}?${params.toString()}`;
}

export function buildAnthropicCostReportEndpoint(now = new Date()): string {
	const { start } = getMonthToDateRange(now);
	// Cost buckets are UTC days and the API returns only buckets that end before ending_at, so a
	// month-to-date window ending at "now" hides today's spend until the next UTC day.
	const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 1));
	const params = new URLSearchParams({
		starting_at: toRfc3339(start),
		ending_at: toRfc3339(end),
		bucket_width: "1d",
		limit: "31",
	});
	params.append("group_by[]", "description");
	return `${ANTHROPIC_COST_REPORT_ENDPOINT}?${params.toString()}`;
}

export function buildLiteLLMKeyInfoEndpoint(baseUrl: string | undefined, targetApiKey: string): string {
	const trimmed = (baseUrl ?? "").trim();
	if (!trimmed) {
		throw new Error("LiteLLM usage checks require a configured provider Base URL.");
	}
	const url = requireHttpsUrl(trimmed, "LiteLLM Base URL");
	const path = url.pathname.replace(/\/+$/u, "");
	const managementPath = path.endsWith("/api/v1")
		? path.slice(0, -"/api/v1".length)
		: path.endsWith("/v1")
			? path.slice(0, -"/v1".length)
			: path;
	const endpoint = new URL(`${managementPath}/key/info`, url.origin);
	endpoint.searchParams.set("key", targetApiKey);
	return endpoint.toString();
}

function getMonthToDateRange(now = new Date()): { start: Date; end: Date } {
	return {
		start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0)),
		end: now,
	};
}

function toRfc3339(date: Date): string {
	return date.toISOString().replace(".000Z", "Z");
}

async function fetchJson(
	endpoint: string,
	providerLabel: string,
	headers: Record<string, string>,
	options: { timeoutMs?: number } = {}
): Promise<unknown> {
	const url = requireHttpsUrl(endpoint, `${providerLabel} usage endpoint`);
	const timeoutMs = options.timeoutMs ?? USAGE_REQUEST_TIMEOUT_MS;
	const controller = new AbortController();
	let timedOut = false;
	const timer = setTimeout(() => {
		timedOut = true;
		controller.abort();
	}, timeoutMs);

	let response: Response;
	let text: string;
	try {
		response = await fetch(url.toString(), {
			method: "GET",
			headers,
			redirect: "error",
			signal: controller.signal,
		});
		text = await readResponseTextLimited(response, providerLabel);
	} catch (error) {
		if (timedOut) {
			throw new Error(`${providerLabel} usage check timed out after ${Math.ceil(timeoutMs / 1000)} seconds.`);
		}
		throw error;
	} finally {
		clearTimeout(timer);
	}

	if (!response.ok) {
		throw new Error(
			`${providerLabel} usage check failed: [${response.status}] ${response.statusText}${text ? `\n${truncate(text)}` : ""}`
		);
	}

	try {
		return JSON.parse(text) as unknown;
	} catch (error) {
		throw new Error(
			`${providerLabel} usage check returned invalid JSON: ${error instanceof Error ? error.message : String(error)}`
		);
	}
}

async function readResponseTextLimited(response: Response, providerLabel: string): Promise<string> {
	if (!response.body) {
		return "";
	}
	const reader = response.body.getReader();
	const decoder = new TextDecoder();
	let totalBytes = 0;
	let text = "";
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) {
				break;
			}
			totalBytes += value.byteLength;
			if (totalBytes > USAGE_RESPONSE_MAX_BYTES) {
				await reader.cancel();
				throw new Error(
					`${providerLabel} usage response exceeded the ${Math.floor(USAGE_RESPONSE_MAX_BYTES / 1024)} KiB limit.`
				);
			}
			text += decoder.decode(value, { stream: true });
		}
		text += decoder.decode();
		return text;
	} finally {
		reader.releaseLock();
	}
}

function truncate(text: string, maxLength = 1000): string {
	return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		throw new Error(`${label} must be an object.`);
	}
	return value as Record<string, unknown>;
}

function asArray(value: unknown, label: string): unknown[] {
	if (!Array.isArray(value)) {
		throw new Error(`${label} must be an array.`);
	}
	return value;
}

function asString(value: unknown, label: string): string {
	if (typeof value === "string") {
		return value;
	}
	if (typeof value === "number" && Number.isFinite(value)) {
		return String(value);
	}
	throw new Error(`${label} must be a string.`);
}

function asNumber(value: unknown, label: string): number {
	if (typeof value === "number" && Number.isFinite(value)) {
		return value;
	}
	if (typeof value === "string" && value.trim()) {
		const parsed = Number(value);
		if (Number.isFinite(parsed)) {
			return parsed;
		}
	}
	throw new Error(`${label} must be a number.`);
}

function optionalNumber(value: unknown, label: string): number | undefined {
	if (value === undefined || value === null) {
		return undefined;
	}
	return asNumber(value, label);
}

function optionalRecord(value: unknown): Record<string, unknown> | undefined {
	return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function parseXaiValue(value: unknown): number | undefined {
	const raw = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>).val : value;
	if (typeof raw === "number" && Number.isFinite(raw)) {
		return raw;
	}
	if (typeof raw === "string" && raw.trim()) {
		const parsed = Number(raw);
		return Number.isFinite(parsed) ? parsed : undefined;
	}
	return undefined;
}

function optionalString(value: unknown): string | undefined {
	return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
