import * as assert from "assert";
import * as vscode from "vscode";
import { onDidChangeCacheUsage, resetCacheUsageForTests } from "../cacheUsage";
import { CommonApi } from "../commonApi";
import { MODEL_PRESETS } from "../modelPresets";
import { OpenaiApi } from "../openai/openaiApi";
import { applyOpenAIPromptCache } from "../promptCache";
import { getRequestedReasoningEffort, normalizeReasoningEffortForModel } from "../reasoningEffort";
import { COPILOT_USAGE_MIME } from "../responseUsage";
import type { HFModelItem } from "../types";

suite("openaiApi", () => {
	test("sends DeepSeek Flash limits, thinking, and normalized per-request effort", () => {
		const preset = MODEL_PRESETS.find((item) => item.id === "deepseek-flash");
		assert.ok(preset);
		const api = new OpenaiApi(preset.model.id);
		for (const selected of [undefined, "low", "high", "max"]) {
			const effort = normalizeReasoningEffortForModel(
				preset.model,
				getRequestedReasoningEffort({ reasoningEffort: "max" }, selected ? { reasoningEffort: selected } : undefined)
			);
			const body = api.prepareRequestBody(
				{ model: preset.model.id, messages: [], stream: true },
				{ ...preset.model, reasoning_effort: effort }
			);
			assert.strictEqual(body.model, "deepseek-flash");
			assert.strictEqual(body.max_tokens, 393216);
			assert.strictEqual(body.max_completion_tokens, undefined);
			assert.strictEqual(body.reasoning_effort, selected ?? "max");
			assert.deepStrictEqual(body.thinking, { type: "enabled" });
			assert.strictEqual(body.prompt_cache_key, undefined);
			assert.strictEqual(body.prompt_cache_retention, undefined);
		}
		assert.strictEqual(preset.model.reasoning_effort, "max");
	});

	test("uses the Azure Foundry api-key header without bearer authorization", () => {
		const headers = CommonApi.prepareHeaders("foundry-secret", "azure-foundry");

		assert.strictEqual(headers["api-key"], "foundry-secret");
		assert.strictEqual(headers.Authorization, undefined);
		assert.strictEqual(headers["Content-Type"], "application/json");
	});

	test("keeps direct Azure Foundry request bodies free of rejected cache and thinking fields", () => {
		for (const presetId of ["azure-foundry-kimi-k2-6", "azure-foundry-deepseek-v4-pro"]) {
			const preset = MODEL_PRESETS.find((item) => item.id === presetId);
			assert.ok(preset);
			const body = new OpenaiApi(preset.model.id, "azure-foundry").prepareRequestBody(
				{
					model: preset.model.id,
					messages: [],
					stream: true,
				},
				preset.model
			);

			assert.strictEqual(body.reasoning_effort, preset.model.reasoning_effort);
			assert.strictEqual(body.thinking, undefined);
			assert.strictEqual(body.prompt_cache_key, undefined);
			assert.strictEqual(body.prompt_cache_retention, undefined);
		}
	});

	test("passes MiniMax M3 OpenAI thinking configuration through request body", () => {
		const api = new OpenaiApi("MiniMax-M3");
		const body = api.prepareRequestBody(
			{
				model: "MiniMax-M3",
				messages: [],
				stream: true,
			},
			model({
				id: "MiniMax-M3",
				owned_by: "minimax",
				baseUrl: "https://api.minimax.io/v1",
				apiMode: "openai",
				max_completion_tokens: 131072,
				thinking: {
					type: "adaptive",
				},
				extra: {
					reasoning_split: true,
				},
			})
		);

		assert.deepStrictEqual(body.thinking, { type: "adaptive" });
		assert.strictEqual(body.reasoning_split, true);
		assert.strictEqual(body.max_completion_tokens, 131072);
	});

	test("sends the MiniMax M4 card's documented thinking, effort, and output limit", () => {
		const preset = MODEL_PRESETS.find((item) => item.id === "minimax-m4-openai");
		assert.ok(preset);
		const api = new OpenaiApi(preset.model.id);
		// MiniMax rejects reasoning_effort "none"; unsupported selections fall back to the card default.
		// https://platform.minimax.io/docs/api-reference/text-openai-api
		for (const [selected, expected] of [
			[undefined, "max"],
			["low", "low"],
			["xhigh", "xhigh"],
			["none", "max"],
			["minimal", "max"],
		] as const) {
			const effort = normalizeReasoningEffortForModel(
				preset.model,
				getRequestedReasoningEffort(undefined, selected ? { reasoningEffort: selected } : undefined)
			);
			const body = api.prepareRequestBody(
				{
					model: preset.model.id,
					messages: [],
					stream: true,
					tools: [{ type: "function", function: { name: "lookup", parameters: { type: "object" } } }],
				},
				effort ? { ...preset.model, reasoning_effort: effort } : preset.model
			);
			applyOpenAIPromptCache(body, {
				model: preset.model,
				baseUrl: preset.model.baseUrl ?? "",
				modelId: preset.model.id,
			});

			assert.strictEqual(body.model, "MiniMax-M4");
			assert.strictEqual(body.reasoning_effort, expected);
			assert.deepStrictEqual(body.thinking, { type: "adaptive" });
			assert.strictEqual(body.reasoning_split, true);
			assert.strictEqual(body.max_completion_tokens, 131072);
			assert.strictEqual(body.max_tokens, undefined);
			assert.strictEqual(body.temperature, undefined);
			assert.strictEqual(body.top_p, undefined);
			assert.strictEqual(body.prompt_cache_key, undefined);
			assert.strictEqual(body.prompt_cache_retention, undefined);
		}

		// MiniMax requires reasoning_content to be returned in tool-call history.
		// https://platform.minimax.io/docs/guides/text-m3-function-call
		const messages = api.convertMessages(
			[
				{
					role: vscode.LanguageModelChatMessageRole.Assistant,
					name: undefined,
					content: [
						new vscode.LanguageModelThinkingPart("Earlier reasoning."),
						new vscode.LanguageModelToolCallPart("call_1", "lookup", { q: "x" }),
					],
				} as unknown as vscode.LanguageModelChatRequestMessage,
			],
			{ includeReasoningInRequest: preset.model.include_reasoning_in_request === true },
			preset.model
		);

		assert.strictEqual(messages.length, 1);
		assert.strictEqual(messages[0].reasoning_content, "Earlier reasoning.");
		assert.strictEqual(messages[0].tool_calls?.[0].function.name, "lookup");
	});

	test("maps MiniMax M3 video data parts to OpenAI video_url content", () => {
		const api = new OpenaiApi("MiniMax-M3");
		const messages = api.convertMessages(
			[
				{
					role: vscode.LanguageModelChatMessageRole.User,
					name: undefined,
					content: [
						new vscode.LanguageModelTextPart("Describe this clip."),
						new vscode.LanguageModelDataPart(new Uint8Array([1, 2, 3]), "video/mp4"),
					],
				} as unknown as vscode.LanguageModelChatRequestMessage,
			],
			{ includeReasoningInRequest: false }
		);

		const content = messages[0].content as unknown as Array<Record<string, unknown>>;
		assert.strictEqual(messages[0].role, "user");
		assert.deepStrictEqual(content[0], {
			type: "text",
			text: "Describe this clip.",
		});
		assert.deepStrictEqual(content[1], {
			type: "video_url",
			video_url: {
				url: "data:video/mp4;base64,AQID",
			},
		});
	});

	test("passes MiMo thinking configuration through request body", () => {
		const api = new OpenaiApi("mimo-v2.5-pro");
		const body = api.prepareRequestBody(
			{
				model: "mimo-v2.5-pro",
				messages: [],
				stream: true,
			},
			model({
				id: "mimo-v2.5-pro",
				owned_by: "mimo",
				baseUrl: "https://api.xiaomimimo.com/v1",
				apiMode: "openai",
				max_completion_tokens: 8192,
				thinking: {
					type: "enabled",
				},
			})
		);

		assert.deepStrictEqual(body.thinking, { type: "enabled" });
		assert.strictEqual(body.max_completion_tokens, 8192);
	});

	for (const presetId of ["zai-glm-5-3", "zai-glm-5-3-flash"]) {
		test(`${presetId} sends preserved thinking and streaming tool controls`, () => {
			const preset = MODEL_PRESETS.find((item) => item.id === presetId);
			assert.ok(preset);
			const body = new OpenaiApi(preset.model.id).prepareRequestBody(
				{ model: preset.model.id, messages: [], stream: true },
				preset.model
			);
			assert.strictEqual(body.model, presetId === "zai-glm-5-3" ? "glm-5.3" : "glm-5.3-flash");
			assert.strictEqual(body.max_tokens, 131072);
			assert.strictEqual(body.max_completion_tokens, undefined);
			assert.strictEqual(body.reasoning_effort, "max");
			assert.deepStrictEqual(body.thinking, { type: "enabled", clear_thinking: false });
			assert.strictEqual(body.temperature, 1);
			assert.strictEqual(body.top_p, 0.95);
			assert.strictEqual(body.stream, true);
			assert.strictEqual(body.tool_stream, true);
			assert.strictEqual(body.extra, undefined);
			assert.strictEqual(body.prompt_cache_key, undefined);
			assert.strictEqual(body.prompt_cache_retention, undefined);
		});
	}

	test("passes saved Z.AI GLM-5.2 preserved thinking configuration through request body", () => {
		const api = new OpenaiApi("glm-5.2");
		const body = api.prepareRequestBody(
			{
				model: "glm-5.2",
				messages: [],
				stream: true,
			},
			model({
				id: "glm-5.2",
				owned_by: "zai",
				baseUrl: "https://api.z.ai/api/coding/paas/v4",
				apiMode: "openai",
				max_tokens: 131072,
				reasoning_effort: "max",
				thinking: {
					type: "enabled",
					clear_thinking: false,
				},
			})
		);

		assert.deepStrictEqual(body.thinking, { type: "enabled", clear_thinking: false });
		assert.strictEqual(body.max_tokens, 131072);
		assert.strictEqual(body.reasoning_effort, "max");
	});

	test("does not invent preserved reasoning content for assistant history", () => {
		const api = new OpenaiApi("glm-5.2");
		const messages = api.convertMessages(
			[
				{
					role: vscode.LanguageModelChatMessageRole.Assistant,
					name: undefined,
					content: [new vscode.LanguageModelTextPart("Visible answer.")],
				} as unknown as vscode.LanguageModelChatRequestMessage,
			],
			{ includeReasoningInRequest: true }
		);

		assert.strictEqual(messages.length, 1);
		assert.strictEqual(messages[0].role, "assistant");
		assert.strictEqual(messages[0].content, "Visible answer.");
		assert.strictEqual(messages[0].reasoning_content, undefined);
	});

	test("fills required direct DeepSeek reasoning and tool-call content", () => {
		const preset = MODEL_PRESETS.find((item) => item.id === "deepseek-flash");
		assert.ok(preset);
		const api = new OpenaiApi(preset.model.id);
		const messages = api.convertMessages(
			[
				{
					role: vscode.LanguageModelChatMessageRole.Assistant,
					name: undefined,
					content: [new vscode.LanguageModelToolCallPart("call-1", "read_file", { path: "README.md" })],
				} as unknown as vscode.LanguageModelChatRequestMessage,
				{
					role: vscode.LanguageModelChatMessageRole.Assistant,
					name: undefined,
					content: [new vscode.LanguageModelTextPart("Visible answer.")],
				} as unknown as vscode.LanguageModelChatRequestMessage,
			],
			{ includeReasoningInRequest: true }
		);

		const body = api.prepareRequestBody({ model: preset.model.id, messages, stream: true }, preset.model, {
			requestInitiator: "test",
			toolMode: vscode.LanguageModelChatToolMode.Auto,
			tools: [{ name: "read_file", description: "Read a file", inputSchema: { type: "object" } }],
		});

		assert.deepStrictEqual(body.messages, [
			{
				role: "assistant",
				tool_calls: [
					{
						id: "call-1",
						type: "function",
						function: { name: "read_file", arguments: '{"path":"README.md"}' },
					},
				],
				reasoning_content: "",
				content: "",
			},
			{ role: "assistant", content: "Visible answer.", reasoning_content: "" },
		]);
	});

	test("preserves exact direct DeepSeek reasoning text during replay", () => {
		const preset = MODEL_PRESETS.find((item) => item.id === "deepseek-flash");
		assert.ok(preset);
		const reasoning = "  Keep this reasoning exactly as received.  \n";
		const api = new OpenaiApi(preset.model.id);
		const messages = api.convertMessages(
			[
				{
					role: vscode.LanguageModelChatMessageRole.Assistant,
					name: undefined,
					content: [
						new vscode.LanguageModelThinkingPart(reasoning),
						new vscode.LanguageModelTextPart("Visible answer."),
					],
				} as unknown as vscode.LanguageModelChatRequestMessage,
			],
			{ includeReasoningInRequest: true }
		);
		const body = api.prepareRequestBody({ model: preset.model.id, messages, stream: true }, preset.model, {
			requestInitiator: "test",
			toolMode: vscode.LanguageModelChatToolMode.Auto,
			tools: [{ name: "read_file", description: "Read a file", inputSchema: { type: "object" } }],
		});

		assert.strictEqual((body.messages as Array<Record<string, unknown>>)[0].reasoning_content, reasoning);
	});

	test("preserves available direct DeepSeek reasoning when the replay flag is false", () => {
		const preset = MODEL_PRESETS.find((item) => item.id === "deepseek-flash");
		assert.ok(preset);
		const reasoning = "  Keep this reasoning even when the flag is false.  ";
		const toolOptions = {
			requestInitiator: "test",
			toolMode: vscode.LanguageModelChatToolMode.Auto,
			tools: [{ name: "read_file", description: "Read a file", inputSchema: { type: "object" } }],
		};
		const api = new OpenaiApi(preset.model.id);
		const messages = api.convertMessages(
			[
				{
					role: vscode.LanguageModelChatMessageRole.Assistant,
					name: undefined,
					content: [
						new vscode.LanguageModelThinkingPart(reasoning),
						new vscode.LanguageModelToolCallPart("call-1", "read_file", { path: "README.md" }),
					],
				} as unknown as vscode.LanguageModelChatRequestMessage,
			],
			{ includeReasoningInRequest: false },
			preset.model,
			toolOptions
		);
		const body = api.prepareRequestBody({ model: preset.model.id, messages, stream: true }, preset.model, toolOptions);
		const withoutTools = api.convertMessages(
			[
				{
					role: vscode.LanguageModelChatMessageRole.Assistant,
					name: undefined,
					content: [
						new vscode.LanguageModelThinkingPart(reasoning),
						new vscode.LanguageModelTextPart("Visible answer."),
					],
				} as unknown as vscode.LanguageModelChatRequestMessage,
			],
			{ includeReasoningInRequest: false },
			preset.model
		);
		const otherProvider = api.convertMessages(
			[
				{
					role: vscode.LanguageModelChatMessageRole.Assistant,
					name: undefined,
					content: [
						new vscode.LanguageModelThinkingPart(reasoning),
						new vscode.LanguageModelTextPart("Visible answer."),
					],
				} as unknown as vscode.LanguageModelChatRequestMessage,
			],
			{ includeReasoningInRequest: false },
			model({
				id: "glm-5.2",
				owned_by: "zai",
				baseUrl: "https://api.z.ai/api/coding/paas/v4",
				thinking: { type: "enabled" },
			}),
			toolOptions
		);

		assert.strictEqual((body.messages as Array<Record<string, unknown>>)[0].reasoning_content, reasoning);
		assert.strictEqual(withoutTools[0].reasoning_content, undefined);
		assert.strictEqual(otherProvider[0].reasoning_content, undefined);
	});

	test("adds DeepSeek replay fields only for thinking-mode tool requests", () => {
		const preset = MODEL_PRESETS.find((item) => item.id === "deepseek-flash");
		assert.ok(preset);
		const api = new OpenaiApi(preset.model.id);
		const messages = [{ role: "assistant", tool_calls: [{ id: "call-1" }] }];
		const toolOptions = {
			requestInitiator: "test",
			toolMode: vscode.LanguageModelChatToolMode.Auto,
			tools: [{ name: "read_file", description: "Read a file", inputSchema: { type: "object" } }],
		};

		const withoutTools = api.prepareRequestBody({ model: preset.model.id, messages, stream: true }, preset.model);
		const thinkingDisabled = api.prepareRequestBody(
			{ model: preset.model.id, messages, stream: true },
			{ ...preset.model, thinking: { type: "disabled" } },
			toolOptions
		);
		const otherProvider = api.prepareRequestBody(
			{ model: "glm-5.2", messages, stream: true },
			model({
				id: "glm-5.2",
				owned_by: "zai",
				baseUrl: "https://api.z.ai/api/coding/paas/v4",
				thinking: { type: "enabled" },
			}),
			toolOptions
		);

		assert.deepStrictEqual(withoutTools.messages, messages);
		assert.deepStrictEqual(thinkingDisabled.messages, messages);
		assert.deepStrictEqual(otherProvider.messages, messages);
	});

	test("uses Kimi K3 request controls and preserves assistant reasoning", () => {
		const preset = MODEL_PRESETS.find((item) => item.id === "kimi-k3");
		assert.ok(preset);

		const api = new OpenaiApi("kimi-k3");
		const body = api.prepareRequestBody(
			{
				model: preset.model.id,
				messages: [],
				stream: true,
			},
			preset.model
		);
		const messages = api.convertMessages(
			[
				{
					role: vscode.LanguageModelChatMessageRole.Assistant,
					name: undefined,
					content: [
						new vscode.LanguageModelThinkingPart("Preserved reasoning."),
						new vscode.LanguageModelTextPart("Visible answer."),
					],
				} as unknown as vscode.LanguageModelChatRequestMessage,
			],
			{ includeReasoningInRequest: preset.model.include_reasoning_in_request === true }
		);

		assert.strictEqual(body.max_completion_tokens, 131072);
		assert.strictEqual(body.max_tokens, undefined);
		assert.strictEqual(body.reasoning_effort, "max");
		assert.strictEqual(body.thinking, undefined);
		assert.strictEqual(body.temperature, undefined);
		assert.strictEqual(body.top_p, undefined);
		assert.strictEqual(messages.length, 1);
		assert.strictEqual(messages[0].role, "assistant");
		assert.strictEqual(messages[0].content, "Visible answer.");
		assert.strictEqual(messages[0].reasoning_content, "Preserved reasoning.");
	});

	test("uses StepFun Step 5 request controls without replaying reasoning", () => {
		const preset = MODEL_PRESETS.find((item) => item.id === "stepfun-step-5");
		assert.ok(preset);

		const api = new OpenaiApi(preset.model.id);
		const body = api.prepareRequestBody(
			{
				model: preset.model.id,
				messages: [],
				stream: true,
			},
			preset.model
		);
		applyOpenAIPromptCache(body, {
			model: preset.model,
			baseUrl: preset.model.baseUrl ?? "",
			modelId: preset.model.id,
		});
		const messages = api.convertMessages(
			[
				{
					role: vscode.LanguageModelChatMessageRole.Assistant,
					name: undefined,
					content: [
						new vscode.LanguageModelThinkingPart("Earlier reasoning."),
						new vscode.LanguageModelTextPart("Visible answer."),
					],
				} as unknown as vscode.LanguageModelChatRequestMessage,
			],
			{ includeReasoningInRequest: preset.model.include_reasoning_in_request === true },
			preset.model
		);

		assert.strictEqual(body.model, "step-5");
		assert.strictEqual(body.max_tokens, 64000);
		assert.strictEqual(body.max_completion_tokens, undefined);
		assert.strictEqual(body.reasoning_effort, "high");
		assert.strictEqual(body.thinking, undefined);
		assert.strictEqual(body.prompt_cache_key, undefined);
		assert.strictEqual(body.user, undefined);
		assert.strictEqual(messages.length, 1);
		assert.strictEqual(messages[0].role, "assistant");
		assert.strictEqual(messages[0].content, "Visible answer.");
		assert.strictEqual(messages[0].reasoning_content, undefined);
	});

	test("uses exact TokenRouter model IDs and documented request controls", () => {
		const expected = new Map([
			[
				"deepseek/deepseek-v4-pro-0813",
				{ maxTokens: 393216, maxCompletionTokens: undefined, effort: "max", thinking: { type: "enabled" } },
			],
			["qwen/qwen3.8-max", { maxTokens: undefined, maxCompletionTokens: 65536, effort: "xhigh", thinking: undefined }],
			["moonshotai/kimi-k3", { maxTokens: undefined, maxCompletionTokens: 131072, effort: "max", thinking: undefined }],
			[
				"z-ai/glm-5.3",
				{
					maxTokens: 131072,
					maxCompletionTokens: undefined,
					effort: "max",
					thinking: { type: "enabled", clear_thinking: false },
				},
			],
		]);

		for (const preset of MODEL_PRESETS.filter((item) => item.providerPresetId === "tokenrouter")) {
			const controls = expected.get(preset.model.id);
			assert.ok(controls, `unexpected TokenRouter model ${preset.model.id}`);
			const api = new OpenaiApi(preset.model.id);
			const body = api.prepareRequestBody(
				{
					model: preset.model.id,
					messages: [],
					stream: true,
				},
				preset.model
			);

			assert.strictEqual(body.model, preset.model.id);
			assert.strictEqual(body.max_tokens, controls.maxTokens);
			assert.strictEqual(body.max_completion_tokens, controls.maxCompletionTokens);
			assert.strictEqual(body.reasoning_effort, controls.effort);
			assert.deepStrictEqual(body.thinking, controls.thinking);
		}
	});

	test("keeps Kimi K2.7 Code request body on official defaults", () => {
		const preset = MODEL_PRESETS.find((item) => item.id === "kimi-k2-7-code");
		assert.ok(preset);

		const api = new OpenaiApi("kimi-k2.7-code");
		const body = api.prepareRequestBody(
			{
				model: preset.model.id,
				messages: [],
				stream: true,
			},
			preset.model
		);

		assert.strictEqual(body.max_completion_tokens, 32768);
		assert.strictEqual(body.max_tokens, undefined);
		assert.strictEqual(body.thinking, undefined);
		assert.strictEqual(body.temperature, undefined);
		assert.strictEqual(body.top_p, undefined);
	});

	test("preserves documented Fireworks request controls", () => {
		const presets = MODEL_PRESETS.filter((item) => item.model.owned_by === "fireworks");
		assert.strictEqual(presets.length, 3);

		for (const preset of presets) {
			const api = new OpenaiApi(preset.model.id);
			const body = api.prepareRequestBody(
				{
					model: preset.model.id,
					messages: [],
					stream: true,
				},
				preset.model
			);

			assert.strictEqual(body.max_tokens, preset.model.max_tokens);
			assert.strictEqual(body.max_completion_tokens, undefined);
			assert.strictEqual(body.reasoning_effort, preset.model.reasoning_effort);
			assert.strictEqual(body.thinking, undefined);
		}
	});

	test("extracts LiteLLM provider-specific reasoning content from stream", async () => {
		const api = new OpenaiApi("litellm-model");
		const parts: unknown[] = [];
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(
					new TextEncoder().encode(
						[
							'data: {"choices":[{"delta":{"provider_specific_fields":{"reasoning_content":"thinking..."}}}]}',
							"",
							'data: {"choices":[{"delta":{"content":"answer"},"finish_reason":"stop"}]}',
							"",
							"data: [DONE]",
							"",
						].join("\n")
					)
				);
				controller.close();
			},
		});

		await api.processStreamingResponse(
			stream,
			{
				report(part) {
					parts.push(part);
				},
			},
			{
				isCancellationRequested: false,
				onCancellationRequested: () => ({ dispose() {} }),
			} as unknown as vscode.CancellationToken
		);

		assert.ok(parts.some((part) => (part as { value?: unknown }).value === "thinking..."));
		assert.ok(parts.some((part) => (part as { value?: unknown }).value === "answer"));
	});

	test("handles StepFun stream reasoning, tool calls, and per-chunk zero usage", async () => {
		const zeroUsage = {
			prompt_tokens: 0,
			completion_tokens: 0,
			total_tokens: 0,
			prompt_tokens_details: { cached_tokens: 0 },
			completion_tokens_details: { reasoning_tokens: 0 },
		};
		const finalUsage = {
			cached_tokens: 3072,
			prompt_tokens: 3113,
			completion_tokens: 45,
			total_tokens: 3158,
			prompt_tokens_details: { cached_tokens: 3072 },
			completion_tokens_details: { reasoning_tokens: 1 },
		};
		const chunk = (choices: unknown[], usage: unknown = zeroUsage) =>
			`data: ${JSON.stringify({ id: "chatcmpl-step", object: "chat.completion.chunk", model: "step-5", agent: "", choices, usage })}`;
		const delta = (value: Record<string, unknown>, finishReason: string | null = null) => [
			{ index: 0, delta: { role: "assistant", ...value }, finish_reason: finishReason },
		];
		const toolCall = (name: string, args: string) => ({
			tool_calls: [{ index: 0, id: "call_step_1", type: "function", function: { name, arguments: args } }],
		});
		const lines = [
			chunk(delta({ reasoning: "Plan ", reasoning_content: "Plan " })),
			chunk(delta({ reasoning: "the read.", reasoning_content: "the read." })),
			chunk(delta({ content: "I will read" })),
			chunk(delta({ content: " the file." })),
			chunk(delta(toolCall("read_file", '{"path":'))),
			chunk(delta(toolCall("", '"README.md"}'))),
			chunk(delta({}, "tool_calls")),
			chunk([], finalUsage),
			"data: [DONE]",
		];
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(new TextEncoder().encode(lines.map((line) => `${line}\n\n`).join("")));
				controller.close();
			},
		});

		resetCacheUsageForTests();
		let cacheRecords = 0;
		const listener = onDidChangeCacheUsage((record) => {
			if (record.modelId === "step-5") {
				cacheRecords += 1;
			}
		});
		const parts: vscode.LanguageModelResponsePart2[] = [];
		try {
			await new OpenaiApi("step-5").processStreamingResponse(
				stream,
				{ report: (part) => parts.push(part) },
				cancellationToken()
			);
		} finally {
			listener.dispose();
		}

		const thinking = parts
			.filter((part): part is vscode.LanguageModelThinkingPart => part instanceof vscode.LanguageModelThinkingPart)
			.map((part) => (Array.isArray(part.value) ? part.value.join("") : part.value))
			.join("");
		const text = parts
			.filter((part): part is vscode.LanguageModelTextPart => part instanceof vscode.LanguageModelTextPart)
			.map((part) => part.value)
			.join("");
		const toolCalls = parts.filter(
			(part): part is vscode.LanguageModelToolCallPart => part instanceof vscode.LanguageModelToolCallPart
		);
		const usageParts = parts.filter(
			(part): part is vscode.LanguageModelDataPart =>
				part instanceof vscode.LanguageModelDataPart && part.mimeType === COPILOT_USAGE_MIME
		);

		assert.strictEqual(thinking, "Plan the read.");
		assert.strictEqual(text.trim(), "I will read the file.");
		assert.strictEqual(toolCalls.length, 1);
		assert.strictEqual(toolCalls[0].callId, "call_step_1");
		assert.strictEqual(toolCalls[0].name, "read_file");
		assert.deepStrictEqual(toolCalls[0].input, { path: "README.md" });
		assert.strictEqual(usageParts.length, 1);
		assert.deepStrictEqual(JSON.parse(new TextDecoder().decode(usageParts[0].data)), {
			prompt_tokens: 3113,
			completion_tokens: 45,
			total_tokens: 3158,
			prompt_tokens_details: { cached_tokens: 3072 },
			completion_tokens_details: { reasoning_tokens: 1 },
		});
		assert.strictEqual(cacheRecords, 1);
	});

	test("emits final message content from OpenAI-compatible stream chunks", async () => {
		const api = new OpenaiApi("final-message-model");
		const parts: unknown[] = [];
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(
					new TextEncoder().encode(
						[
							'data: {"choices":[{"message":{"role":"assistant","content":"final answer"},"finish_reason":"stop"}]}',
							"",
							"data: [DONE]",
							"",
						].join("\n")
					)
				);
				controller.close();
			},
		});

		await api.processStreamingResponse(
			stream,
			{
				report(part) {
					parts.push(part);
				},
			},
			{
				isCancellationRequested: false,
				onCancellationRequested: () => ({ dispose() {} }),
			} as unknown as vscode.CancellationToken
		);

		assert.ok(parts.some((part) => (part as { value?: unknown }).value === "final answer"));
	});

	test("emits final message tool calls from OpenAI-compatible stream chunks", async () => {
		const api = new OpenaiApi("final-tool-model");
		const parts: unknown[] = [];
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(
					new TextEncoder().encode(
						[
							'data: {"choices":[{"message":{"role":"assistant","tool_calls":[{"id":"call_1","type":"function","function":{"name":"read_file","arguments":"{\\"path\\":\\"README.md\\"}"}}]},"finish_reason":"tool_calls"}]}',
							"",
							"data: [DONE]",
							"",
						].join("\n")
					)
				);
				controller.close();
			},
		});

		await api.processStreamingResponse(
			stream,
			{
				report(part) {
					parts.push(part);
				},
			},
			{
				isCancellationRequested: false,
				onCancellationRequested: () => ({ dispose() {} }),
			} as unknown as vscode.CancellationToken
		);

		assert.ok(
			parts.some((part) => {
				const toolCall = part as { callId?: unknown; name?: unknown; input?: unknown };
				return toolCall.callId === "call_1" && toolCall.name === "read_file";
			})
		);
	});

	test("does not emit collected usage after cancellation", async () => {
		const api = new OpenaiApi("cancelled-usage-model");
		const parts: vscode.LanguageModelResponsePart2[] = [];
		let cancelled = false;
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(
					new TextEncoder().encode(
						[
							'data: {"choices":[{"delta":{"content":"answer"},"finish_reason":"stop"}],"usage":{"prompt_tokens":100,"completion_tokens":5,"total_tokens":105}}',
							"",
							"data: [DONE]",
							"",
						].join("\n")
					)
				);
				controller.close();
			},
		});

		await api.processStreamingResponse(
			stream,
			{
				report(part) {
					parts.push(part);
					if (part instanceof vscode.LanguageModelTextPart && part.value === "answer") {
						cancelled = true;
					}
				},
			},
			{
				get isCancellationRequested() {
					return cancelled;
				},
				onCancellationRequested: () => ({ dispose() {} }),
			} as unknown as vscode.CancellationToken
		);

		assert.ok(parts.some((part) => part instanceof vscode.LanguageModelTextPart && part.value === "answer"));
		assert.ok(
			!parts.some((part) => part instanceof vscode.LanguageModelDataPart && part.mimeType === COPILOT_USAGE_MIME)
		);
	});

	test("processes a final data line that has no trailing newline", async () => {
		const api = new OpenaiApi("buffered-model");
		const parts: vscode.LanguageModelResponsePart2[] = [];
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(
					new TextEncoder().encode(
						'data: {"choices":[{"delta":{"content":"final answer"},"finish_reason":"stop"}]}'
					)
				);
				controller.close();
			},
		});

		await api.processStreamingResponse(stream, { report: (part) => parts.push(part) }, cancellationToken());

		assert.ok(parts.some((part) => part instanceof vscode.LanguageModelTextPart && part.value === "final answer"));
	});

	test("rejects when the stream reports a provider error after returning 200", async () => {
		const api = new OpenaiApi("error-model");
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(
					new TextEncoder().encode(
						'data: {"error":{"type":"server_error","message":"upstream overloaded"}}\n'
					)
				);
				controller.close();
			},
		});

		await assert.rejects(
			api.processStreamingResponse(stream, { report() {} }, cancellationToken()),
			/OpenAI streaming error: server_error: upstream overloaded/
		);
	});

	test("does not emit both reasoning_effort and nested reasoning.effort", () => {
		const api = new OpenaiApi("reasoning-model");
		const body = api.prepareRequestBody(
			{ model: "reasoning-model", messages: [], stream: true },
			model({
				id: "reasoning-model",
				owned_by: "openai",
				apiMode: "openai",
				reasoning_effort: "high",
				reasoning: { effort: "low", exclude: true },
			})
		);

		assert.strictEqual(body.reasoning_effort, "high");
		assert.deepStrictEqual(body.reasoning, { exclude: true });
	});
});

function model(overrides: Partial<HFModelItem>): HFModelItem {
	return {
		id: "model",
		owned_by: "provider",
		...overrides,
	};
}

function cancellationToken(): vscode.CancellationToken {
	return {
		isCancellationRequested: false,
		onCancellationRequested: () => ({ dispose() {} }),
	} as unknown as vscode.CancellationToken;
}
