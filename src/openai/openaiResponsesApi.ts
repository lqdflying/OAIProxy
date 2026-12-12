import { prepareMessagesForApi, type ContentOptions } from "../messageContent";
import * as vscode from "vscode";
import {
	CancellationToken,
	LanguageModelChatRequestMessage,
	ProvideLanguageModelChatResponseOptions,
	LanguageModelResponsePart2,
	Progress,
} from "vscode";

import type { HFModelItem } from "../types";
import type { OpenAIToolCall } from "./openaiTypes";

import {
	isImageMimeType,
	createDataUrl,
	isToolResultPart,
	collectToolResultText,
	convertToolsToOpenAIResponses,
	mapRole,
	parseModelId,
} from "../utils";

import { CommonApi } from "../commonApi";
import { logger } from "../logger";
import { createLanguageModelThinkingPart, getLanguageModelThinkingText, isLanguageModelThinkingPart } from "../vscodeCompat";
import { logCacheUsage } from "../promptCache";
import { ResponseUsageAccumulator } from "../responseUsage";
import { createProviderStreamError, extractProviderErrorMessage } from "../streamUtils";
import { applyXaiGrokOAuthHeaders, isXaiGrokOAuthBaseUrl } from "../xaiOAuth";
import {
	applyOpenAICodexOAuthHeaders,
	isOpenAICodexOAuthBaseUrl,
	isOpenAICodexOAuthProvider,
} from "../openaiOAuth";
import { createOpenAIResponsesConversationKey, type OpenAIResponsesStateIdentity } from "./openaiResponsesState";
import { OPENAI_RESPONSES_REPLAY_METADATA, readResponsesReplayItem, restoreResponsesReplay, type ResponsesReplayItem } from "./openaiResponsesReplay";

export interface ResponsesInputMessage {
	role: "user" | "assistant" | "system" | "developer";
	content: ResponsesContentPart[] | string;
	type?: "message";
	id?: string;
	status?: "completed" | "incomplete";
}

export interface ResponsesContentPart {
	type: "input_text" | "input_image" | "output_text" | "summary_text";
	text?: string;
	image_url?: string;
	detail?: "auto";
}

export interface ResponsesFunctionCall {
	type: "function_call";
	id?: string;
	call_id: string;
	name: string;
	arguments: string;
	status?: "completed";
}

export interface ResponsesFunctionCallOutput {
	type: "function_call_output";
	call_id: string;
	output: string;
	id?: string;
	status?: "completed";
}

export interface ResponsesReasoning {
	type: "reasoning";
	summary: ResponsesContentPart[];
	id?: string;
	encrypted_content?: string;
	status?: "completed";
}

export type ResponsesInputItem =
	| ResponsesInputMessage
	| ResponsesFunctionCall
	| ResponsesFunctionCallOutput
	| ResponsesReasoning;

function extractResponsesStreamErrorMessage(
	parsed: Record<string, unknown>,
	responseObject: Record<string, unknown> | undefined
): string | undefined {
	const direct = extractProviderErrorMessage(parsed);
	if (direct) {
		return direct;
	}

	const nested = responseObject?.error;
	if (nested !== undefined) {
		const message = extractProviderErrorMessage({ error: nested });
		if (message) {
			return message;
		}
	}

	const source = responseObject ?? parsed;
	if (source.code !== undefined || source.message !== undefined) {
		return extractProviderErrorMessage({
			error: {
				code: source.code,
				message: source.message,
			},
		});
	}
	return undefined;
}

/** Official GPT-6.2 and GPT-6.3 models and their dated snapshots (`gpt-6.2-astra`, `gpt-6.3-sol-…`). */
const GPT62_PLUS_MODEL_PATTERN = /^gpt-6\.(?:2|3)(?:-|$)/;

/**
 * Models starting with GPT-6.2 render top-level `instructions` after `input`, outside every cache
 * boundary, and bill them uncached on each request. A `developer` message that leads `input`
 * stays cacheable: https://developers.openai.com/api/docs/guides/prompt-caching
 * The Codex client sends its base instructions the same way and its request has no `instructions`
 * field: https://github.com/openai/codex/blob/main/codex-rs/core/src/client.rs
 */
export function shouldSendOpenAIResponsesDeveloperSystem(modelId: string): boolean {
	return GPT62_PLUS_MODEL_PATTERN.test(modelId.trim());
}

export class OpenaiResponsesApi extends CommonApi<ResponsesInputItem, Record<string, unknown>> {
	private _responseId: string | null = null;
	private _sawOutputTextDelta = false;
	private _conversationKey: string | undefined;
	private readonly _replayOutput = new Map<number, ResponsesReplayItem>();

	constructor(modelId: string, private readonly _replayIdentity?: OpenAIResponsesStateIdentity) {
		super(modelId);
		if (_replayIdentity) {
			this._conversationKey = createOpenAIResponsesConversationKey(_replayIdentity, []);
		}
	}

	get conversationKey(): string | undefined {
		return this._conversationKey;
	}

	get responseId(): string | null {
		return this._responseId;
	}

	convertMessages(
		messages: readonly LanguageModelChatRequestMessage[],
		modelConfig: { includeReasoningInRequest: boolean } & ContentOptions,
		options?: { replayResponsesItemIds?: boolean; codexEasyInput?: boolean }
	): ResponsesInputItem[] {
		messages = prepareMessagesForApi(messages, { ...modelConfig, apiMode: "openai-responses" });
		const out: ResponsesInputItem[] = [];
		const replayResponsesItemIds = options?.replayResponsesItemIds !== false;
		const codexEasyInput = options?.codexEasyInput === true;

		for (let messageIndex = 0; messageIndex < messages.length; messageIndex++) {
			const outputStart = out.length;
			const m = messages[messageIndex];
			const role = mapRole(m);
			const textParts: string[] = [];
			const imageParts: vscode.LanguageModelDataPart[] = [];
			const toolCalls: OpenAIToolCall[] = [];
			const toolResults: { callId: string; content: string }[] = [];
			const thinkingParts: string[] = [];

			for (let partIndex = 0; partIndex < (m.content ?? []).length; partIndex++) {
				const part = m.content?.[partIndex];
				if (part instanceof vscode.LanguageModelTextPart) {
					textParts.push(part.value);
				} else if (part instanceof vscode.LanguageModelDataPart && isImageMimeType(part.mimeType)) {
					imageParts.push(part);
				} else if (part instanceof vscode.LanguageModelToolCallPart) {
					const id = part.callId || `call_${messageIndex}_${partIndex}`;
					let args = "{}";
					try {
						args = JSON.stringify(part.input ?? {});
					} catch {
						args = "{}";
					}
					toolCalls.push({ id, type: "function", function: { name: part.name, arguments: args } });
				} else if (isToolResultPart(part)) {
					const callId = (part as { callId?: string }).callId ?? "";
					const content = collectToolResultText(part as { content?: ReadonlyArray<unknown> });
					toolResults.push({ callId, content });
				} else if (isLanguageModelThinkingPart(part) && modelConfig.includeReasoningInRequest) {
					thinkingParts.push(getLanguageModelThinkingText(part));
				}
			}

			const joinedText = textParts.join("").trim();
			const joinedThinking = thinkingParts.join("").trim();

			// assistant message (optional)
			if (role === "assistant") {
				if (codexEasyInput && joinedThinking) {
					out.push({
						summary: [{ type: "summary_text", text: joinedThinking }],
						type: "reasoning",
					});
				}

				if (joinedText) {
					if (codexEasyInput) {
						out.push({ role: "assistant", content: joinedText });
					} else {
						out.push({
							role: "assistant",
							content: [{ type: "output_text", text: joinedText }],
							type: "message",
							...(replayResponsesItemIds ? { id: `msg_${messageIndex}` } : {}),
							status: "completed",
						});
					}
				}

				if (joinedThinking && !codexEasyInput) {
					out.push({
						summary: [{ type: "summary_text", text: joinedThinking }],
						type: "reasoning",
						...(replayResponsesItemIds ? { id: `tk_${messageIndex}` } : {}),
						status: "completed",
					});
				}

				for (const tc of toolCalls) {
					out.push({
						type: "function_call",
						...(replayResponsesItemIds ? { id: `fc_${tc.id}` } : {}),
						call_id: tc.id,
						name: tc.function.name,
						arguments: tc.function.arguments,
						...(codexEasyInput ? {} : { status: "completed" as const }),
					});
				}
				const restored = restoreResponsesReplay(m.content ?? [], this._conversationKey, out.slice(outputStart));
				if (restored) {
					out.splice(outputStart, out.length - outputStart, ...restored);
				}
			}

			// tool outputs
			for (let toolResultIndex = 0; toolResultIndex < toolResults.length; toolResultIndex++) {
				const tr = toolResults[toolResultIndex];
				if (!tr.callId) {
					continue;
				}
				out.push({
					type: "function_call_output",
					call_id: tr.callId,
					output: tr.content || "",
					...(replayResponsesItemIds ? { id: `fco_${messageIndex}_${toolResultIndex}` } : {}),
					...(codexEasyInput ? {} : { status: "completed" as const }),
				});
			}

			// user message
			if (role === "user") {
				const contentArray: ResponsesContentPart[] = [];
				if (joinedText) {
					contentArray.push({ type: "input_text", text: joinedText });
				}
				for (const imagePart of imageParts) {
					const dataUrl = createDataUrl(imagePart, modelConfig);
					contentArray.push({ type: "input_image", image_url: dataUrl, detail: "auto" });
				}
				if (contentArray.length > 0) {
					if (codexEasyInput) {
						out.push({
							role: "user",
							content: imageParts.length > 0 ? contentArray : joinedText,
						});
					} else {
						out.push({
							role: "user",
							content: contentArray,
							type: "message",
							status: "completed",
						});
					}
				}
			}

			// system message (used to build `instructions` in request body)
			if (role === "system" && joinedText) {
				this._systemContent = joinedText;
			}
			if (!this._conversationKey && this._replayIdentity && role === "user") {
				this._conversationKey = createOpenAIResponsesConversationKey(this._replayIdentity, out);
			}
		}

		// the last user message may be incomplete
		if (out.length > 0) {
			const lastItem = out[out.length - 1];
			if (lastItem && typeof lastItem === "object" && "type" in lastItem) {
				const item = lastItem as unknown as Record<string, unknown>;
				if (item.type === "message" && item.role === "user") {
					item.status = "incomplete";
				}
			}
		}
		return out;
	}

	prepareRequestBody(
		rb: Record<string, unknown>,
		um: HFModelItem | undefined,
		options?: ProvideLanguageModelChatResponseOptions,
		baseUrl?: string
	): Record<string, unknown> {
		const isPlainObject = (v: unknown): v is Record<string, unknown> =>
			!!v && typeof v === "object" && !Array.isArray(v);

		// Add system content if we extracted it
		if (this._systemContent) {
			const modelId = typeof rb.model === "string" ? rb.model : this._modelId;
			if (shouldSendOpenAIResponsesDeveloperSystem(modelId) && Array.isArray(rb.input)) {
				const developerMessage: ResponsesInputMessage =
					um?.authMode === "oauth" && isOpenAICodexOAuthProvider(um.owned_by, um.authMode, baseUrl)
						? { role: "developer", content: this._systemContent }
						: {
								role: "developer",
								content: [{ type: "input_text", text: this._systemContent }],
								type: "message",
								status: "completed",
							};
				rb.input = [developerMessage, ...rb.input];
			} else {
				rb.instructions = this._systemContent;
			}
		}

		// temperature
		if (um?.temperature !== undefined && um.temperature !== null) {
			rb.temperature = um.temperature;
		}

		// top_p
		if (um?.top_p !== undefined && um.top_p !== null) {
			rb.top_p = um.top_p;
		}

		// max_output_tokens
		if (um?.max_completion_tokens !== undefined) {
			rb.max_output_tokens = um.max_completion_tokens;
		} else if (um?.max_tokens !== undefined) {
			rb.max_output_tokens = um.max_tokens;
		}

		// OpenAI reasoning configuration
		if (um?.reasoning_effort !== undefined) {
			const existing = isPlainObject(rb.reasoning) ? { ...(rb.reasoning as Record<string, unknown>) } : {};
			rb.reasoning = {
				...existing,
				effort: um.reasoning_effort,
			};
		}

		// thinking (Volcengine/Zai provider)
		if (um?.thinking?.type !== undefined || um?.thinking?.clear_thinking !== undefined) {
			const thinking: Record<string, unknown> = {};
			if (um.thinking.type !== undefined) {
				thinking.type = um.thinking.type;
			}
			if (um.thinking.clear_thinking !== undefined) {
				thinking.clear_thinking = um.thinking.clear_thinking;
			}
			rb.thinking = thinking;
		}

		// stop
		if (options?.modelOptions) {
			const mo = options.modelOptions as Record<string, unknown>;
			if (typeof mo.stop === "string" || Array.isArray(mo.stop)) {
				rb.stop = mo.stop;
			}
		}

		// tools
		const toolConfig = convertToolsToOpenAIResponses(options);
		if (toolConfig.tools) {
			rb.tools = toolConfig.tools;
		}
		if (toolConfig.tool_choice) {
			rb.tool_choice = toolConfig.tool_choice;
		}

		// Process extra configuration parameters
		if (um?.extra && typeof um.extra === "object") {
			for (const [key, value] of Object.entries(um.extra)) {
				if (value !== undefined) {
					// Deep-merge reasoning config so `extra.reasoning` doesn't clobber `reasoning.effort`.
					if (key === "reasoning" && isPlainObject(value) && isPlainObject(rb.reasoning)) {
						rb.reasoning = { ...(rb.reasoning as Record<string, unknown>), ...(value as Record<string, unknown>) };
						continue;
					}
					if (key === "tools" && Array.isArray(value) && Array.isArray(rb.tools)) {
						rb.tools = [...rb.tools, ...value];
					} else {
						rb[key] = value;
					}
				}
			}
		}

		// The ChatGPT/Codex OAuth Responses route is stateless and rejects omitted
		// or true storage and several controls supported by the public Responses API.
		// Keep direct OpenAI API-key Responses requests unchanged.
		if (um?.authMode === "oauth" && isOpenAICodexOAuthProvider(um.owned_by, um.authMode, baseUrl)) {
			rb.store = false;
			// The ChatGPT/Codex backend still uses the pre-rename Fast tier name.
			// Keep `fast` as the public/configured alias and translate it on the wire.
			if (rb.service_tier === "fast") {
				rb.service_tier = "priority";
			}
			const include = Array.isArray(rb.include)
				? rb.include.filter((value): value is string => typeof value === "string")
				: [];
			if (!include.includes("reasoning.encrypted_content")) {
				rb.include = [...include, "reasoning.encrypted_content"];
			}
			for (const field of [
				"context_management",
				"metadata",
				"max_output_tokens",
				"temperature",
				"top_p",
				"prompt_cache_retention",
			]) {
				delete rb[field];
			}
		}

		return rb;
	}

	async processStreamingResponse(
		responseBody: ReadableStream<Uint8Array>,
		progress: Progress<LanguageModelResponsePart2>,
		token: CancellationToken
	): Promise<void> {
		this._responseId = null;
		this._replayOutput.clear();
		const modelId = this._modelId;
		logger.debug("responses.stream.start", { modelId });
		const reader = responseBody.getReader();
		const decoder = new TextDecoder();
		let buffer = "";
		const responseUsage = new ResponseUsageAccumulator("openai-responses");
		let completed = false;
		let sawProviderError = false;
		let providerErrorMessage: string | undefined;

		const handleLine = async (line: string): Promise<void> => {
			if (!line.startsWith("data:")) {
				return;
			}
			const data = line.slice(5).trim();
			logger.debug("responses.stream.chunk", { modelId, data });
			if (data === "[DONE]") {
				await this.flushToolCallBuffers(progress, false);
				return;
			}

			try {
				const parsed = JSON.parse(data) as Record<string, unknown>;
				responseUsage.record(parsed);
				this.observeResponseCompletion(parsed);
				const eventType = typeof parsed.type === "string" ? parsed.type : "";
				const responseObject =
					parsed.response && typeof parsed.response === "object" && !Array.isArray(parsed.response)
						? (parsed.response as Record<string, unknown>)
						: undefined;
				const responseStatus = typeof responseObject?.status === "string" ? responseObject.status : "";
				if (
					eventType === "error" ||
					eventType === "response.failed" ||
					eventType === "response.cancelled" ||
					responseStatus === "failed" ||
					responseStatus === "cancelled"
				) {
					sawProviderError = true;
					providerErrorMessage = extractResponsesStreamErrorMessage(parsed, responseObject) ?? providerErrorMessage;
				}
				logCacheUsage("openai-responses", modelId, parsed);
				await this.processEvent(parsed, progress);
			} catch (e) {
				// A malformed payload can contain opaque reasoning. Never print the raw chunk
				// or JSON.parse's error message (which can quote the offending content).
				console.error("[OpenAI-Responses Provider] Failed to process SSE chunk");
				logger.error("responses.stream.chunk.error", {
					modelId,
					errorType: e instanceof Error ? e.name : "unknown",
					rawLength: data.length,
				});
			}
		};

		try {
			while (true) {
				if (token.isCancellationRequested) {
					break;
				}

				const { done, value } = await reader.read();
				if (value?.byteLength) { this.observeStreamChunk(); }
				if (done) {
					break;
				}

				buffer += decoder.decode(value, { stream: true });
				const lines = buffer.split("\n");
				buffer = lines.pop() || "";

				for (const line of lines) {
					await handleLine(line);
				}
			}
			buffer += decoder.decode();
			if (buffer.length > 0) {
				for (const line of buffer.split("\n")) {
					await handleLine(line);
				}
				buffer = "";
			}
			if (sawProviderError && !token.isCancellationRequested) {
				this._responseId = null;
				throw createProviderStreamError("OpenAI Responses", providerErrorMessage);
			}
			completed = !token.isCancellationRequested && !sawProviderError;
			logger.debug("responses.stream.done", { modelId, responseId: this._responseId ?? "" });
		} catch (e) {
			console.error("[OpenAI-Responses Provider] Streaming response error:", e);
			logger.error("responses.stream.error", { modelId, error: e instanceof Error ? e.message : String(e) });
			throw e;
		} finally {
			reader.releaseLock();
			this.reportEndThinking(progress);
			if (completed) {
				const output = [...this._replayOutput.entries()].sort(([a], [b]) => a - b).map(([, item]) => item);
				if (this._conversationKey && this._responseId && output.some((item) => item.type === "reasoning")) {
					progress.report(createLanguageModelThinkingPart("", this._responseId, {
						[OPENAI_RESPONSES_REPLAY_METADATA]: { version: 1, scope: this._conversationKey, output },
					}));
				}
				const usagePart = responseUsage.toDataPart();
				if (usagePart) {
					progress.report(usagePart);
				}
			}
			this._replayOutput.clear();
		}
	}

	private coerceText(value: unknown): string {
		if (typeof value === "string") {
			return value;
		}
		if (value && typeof value === "object") {
			const obj = value as Record<string, unknown>;
			if (typeof obj.text === "string") {
				return obj.text;
			}
			if (typeof obj.thinking === "string") {
				return obj.thinking;
			}
			if (typeof obj.reasoning === "string") {
				return obj.reasoning;
			}
			if (typeof obj.summary === "string") {
				return obj.summary;
			}
			if (typeof obj.value === "string") {
				return obj.value;
			}
		}
		return "";
	}

	private looksLikeReasoningConfigValue(value: string): boolean {
		const v = (value || "").trim().toLowerCase();
		return (
			v === "high" ||
			v === "medium" ||
			v === "low" ||
			v === "minimal" ||
			v === "auto" ||
			v === "none" ||
			v === "detailed" ||
			v === "concise"
		);
	}

	private processOutputTextChunk(text: string, progress: Progress<LanguageModelResponsePart2>): void {
		if (!text) {
			return;
		}
		// Process XML think blocks or text content (mutually exclusive)
		const xmlRes = this.processXmlThinkBlocks(text, progress);
		if (xmlRes.emittedText) {
			this._hasEmittedAssistantText = true;
			this._hasEmittedText = true;
		}
		if (!xmlRes.emittedAny) {
			this.reportEndThinking(progress);

			const res = this.processTextContent(text, progress);
			if (res.emittedAny) {
				this._hasEmittedAssistantText = true;
				this._hasEmittedText = true;
			}
		}
	}

	private async processEvent(
		event: Record<string, unknown>,
		progress: Progress<LanguageModelResponsePart2>
	): Promise<void> {
		const eventType = typeof event.type === "string" ? event.type : "";
		if (!eventType) {
			return;
		}

		// A response id is only resumable when the stream reached a terminal event
		// that leaves stored state behind. `response.incomplete` (for example a
		// max_output_tokens stop) is explicitly continuable with
		// `previous_response_id`; failed/cancelled/error turns are not.
		const terminalResponseEvent =
			eventType === "response.completed" || eventType === "response.done" || eventType === "response.incomplete";
		if (terminalResponseEvent) {
			this.captureResponseIdFromEvent(event);
		} else if (eventType === "response.failed" || eventType === "response.cancelled" || eventType === "error") {
			this._responseId = null;
		}

		switch (eventType) {
			case "error": {
				// The stream reader reports the provider error; do not print raw events.
				return;
			}

			// Output text delta events
			case "response.output_text.delta":
			case "response.refusal.delta": {
				this._sawOutputTextDelta = true;
				const delta = this.coerceText(event.delta);
				this.processOutputTextChunk(delta, progress);
				return;
			}

			// Output text done events
			case "response.output_text.done": {
				// Some gateways only emit a final "done" payload (no deltas).
				if (this._sawOutputTextDelta) {
					this._sawOutputTextDelta = false;
					this._hasEmittedText = false;
					return;
				}
				const text = this.coerceText(event.text);
				this.processOutputTextChunk(text, progress);
				return;
			}
			case "response.refusal.done": {
				return;
			}

			// Reasoning delta events
			case "response.reasoning.delta":
			case "response.reasoning_text.delta":
			case "response.reasoning_summary.delta":
			case "response.reasoning_summary_text.delta":
			case "response.thinking.delta":
			case "response.thinking_summary.delta":
			case "response.thought.delta":
			case "response.thought_summary.delta": {
				this._hasEmittedThinking = false;
				this.processReasoningText(event, progress);
				return;
			}

			// Reasoning done events
			case "response.reasoning.done":
			case "response.reasoning_text.done":
			case "response.reasoning_summary.done":
			case "response.reasoning_summary_text.done":
			case "response.thinking.done":
			case "response.thinking_summary.done":
			case "response.thought.done":
			case "response.thought_summary.done": {
				if (this._hasEmittedThinking) {
					this.reportEndThinking(progress);
					this._hasEmittedThinking = false;
					return;
				}

				this.processReasoningText(event, progress);
				this.reportEndThinking(progress);
				return;
			}

			// Tool call events
			case "response.function_call_arguments.delta":
			case "response.function_call_arguments.done": {
				this.reportEndThinking(progress);

				// SSEProcessor-like: if first tool call appears after text, emit a whitespace
				// to ensure any UI buffers/linkifiers are flushed without adding visible noise.
				if (!this._emittedBeginToolCallsHint && this._hasEmittedAssistantText) {
					progress.report(new vscode.LanguageModelTextPart(" "));
					this._emittedBeginToolCallsHint = true;
				}

				const idx = (event.output_index as number) ?? 0;
				if (this._completedToolCallIndices.has(idx)) {
					return;
				}

				const callId = this.getCallIdFromEvent(event);
				const name = typeof event.name === "string" ? event.name : "";
				const chunk =
					eventType === "response.function_call_arguments.delta"
						? typeof event.delta === "string"
							? event.delta
							: ""
						: typeof event.arguments === "string"
							? event.arguments
							: "";

				const buf = this._toolCallBuffers.get(idx) ?? { args: "" };
				if (!buf.id && callId) {
					buf.id = callId;
				}
				if (!buf.name && name) {
					buf.name = name;
				}

				if (eventType === "response.function_call_arguments.delta") {
					if (chunk) {
						buf.args += chunk;
					}
				} else {
					// "done" events typically provide the full argument string.
					buf.args = chunk;
				}
				this._toolCallBuffers.set(idx, buf);

				await this.tryEmitBufferedToolCall(idx, progress);
				if (eventType === "response.function_call_arguments.done") {
					await this.flushToolCallBuffers(progress, true);
				}
				return;
			}

			case "response.output_item.added":
			case "response.output_item.done": {
				const item = event.item && typeof event.item === "object" ? (event.item as Record<string, unknown>) : null;
				if (eventType === "response.output_item.done") {
					this.captureReplayItem(item, event.output_index);
				}
				if (!item || item.type !== "function_call") {
					return;
				}

				this.reportEndThinking(progress);

				// SSEProcessor-like: if first tool call appears after text, emit a whitespace
				// to ensure any UI buffers/linkifiers are flushed without adding visible noise.
				if (!this._emittedBeginToolCallsHint && this._hasEmittedAssistantText) {
					progress.report(new vscode.LanguageModelTextPart(" "));
					this._emittedBeginToolCallsHint = true;
				}

				const idx = (event.output_index as number) ?? 0;
				if (this._completedToolCallIndices.has(idx)) {
					return;
				}

				const callId = this.getCallIdFromEvent(item);
				const name =
					typeof item.name === "string"
						? item.name
						: item.function &&
							  typeof item.function === "object" &&
							  typeof (item.function as Record<string, unknown>).name === "string"
							? String((item.function as Record<string, unknown>).name)
							: "";
				const args =
					typeof item.arguments === "string"
						? item.arguments
						: item.function &&
							  typeof item.function === "object" &&
							  typeof (item.function as Record<string, unknown>).arguments === "string"
							? String((item.function as Record<string, unknown>).arguments)
							: "";

				const buf = this._toolCallBuffers.get(idx) ?? { args: "" };
				if (!buf.id && callId) {
					buf.id = callId;
				}
				if (!buf.name && name) {
					buf.name = name;
				}
				if (args) {
					buf.args = args;
				}
				this._toolCallBuffers.set(idx, buf);

				await this.tryEmitBufferedToolCall(idx, progress);
				if (eventType === "response.output_item.done") {
					await this.flushToolCallBuffers(progress, true);
				}
				return;
			}

			case "response.completed":
			case "response.done":
			case "response.incomplete": {
				const response = event.response as { output?: unknown[] } | undefined;
				if (this._conversationKey && Array.isArray(response?.output)) {
					for (const [index, item] of response.output.entries()) {
						// Some routes send output only in the terminal event. Reuse the normal
						// item handler; completed tool indices prevent duplicate tool calls.
						await this.processEvent({ type: "response.output_item.done", output_index: index, item }, progress);
					}
				}
				// End of message - ensure thinking is ended and flush all tool calls
				await this.flushToolCallBuffers(progress, false);
				this.reportEndThinking(progress);
				return;
			}
		}
	}

	private captureReplayItem(item: unknown, index: unknown): void {
		if (!this._conversationKey || typeof index !== "number" || !Number.isSafeInteger(index) || index < 0) {
			return;
		}
		const parsed = readResponsesReplayItem(item);
		if (parsed) {
			this._replayOutput.set(index, parsed);
		}
	}

	private captureResponseIdFromEvent(event: Record<string, unknown>): void {
		if (this._responseId) {
			return;
		}

		const responseId = event.response_id;
		if (typeof responseId === "string" && responseId.trim()) {
			this._responseId = responseId;
			return;
		}

		const response = event.response;
		if (response && typeof response === "object" && !Array.isArray(response)) {
			const responseRecord = response as Record<string, unknown>;
			const status = typeof responseRecord.status === "string" ? responseRecord.status : "";
			if (status && status !== "completed" && status !== "incomplete") {
				return;
			}
			const id = responseRecord.id;
			if (typeof id === "string" && id.trim()) {
				this._responseId = id;
			}
		}
	}

	private processReasoningText(
		event: Record<string, unknown>,
		progress: vscode.Progress<vscode.LanguageModelResponsePart2>
	) {
		const candidates = [
			this.coerceText(event.delta),
			this.coerceText(event.text),
			this.coerceText((event as Record<string, unknown>).reasoning),
			this.coerceText((event as Record<string, unknown>).summary),
		].filter(Boolean);

		for (const chunk of candidates) {
			if (this.looksLikeReasoningConfigValue(chunk)) {
				continue;
			}
			this.bufferThinkingContent(chunk, progress);
			break;
		}
	}

	private getCallIdFromEvent(event: Record<string, unknown>): string {
		const callIdRaw = event.call_id ?? event.callId ?? event.id ?? event.item_id;
		return typeof callIdRaw === "string" ? callIdRaw : "";
	}

	async *createMessage(
		model: HFModelItem,
		systemPrompt: string,
		messages: { role: string; content: string }[],
		baseUrl: string,
		apiKey: string,
		signal?: AbortSignal
	): AsyncGenerator<{ type: "text"; text: string }> {
		// Convert to Responses API format
		const input: ResponsesInputItem[] = [];

		// Add system prompt as a system message or via instructions
		if (systemPrompt) {
			input.push({
				role: "system",
				content: [{ type: "input_text", text: systemPrompt }],
				type: "message",
				id: "msg_system",
				status: "completed",
			});
		}

		// Add user/assistant messages
		for (let i = 0; i < messages.length; i++) {
			const msg = messages[i];
			const role = msg.role === "user" || msg.role === "assistant" || msg.role === "system" ? msg.role : "user";
			input.push({
				role,
				content: [{ type: "input_text", text: msg.content }],
				type: "message",
				id: `msg_${i}`,
				status: "completed",
			});
		}

		// Build request body
		let requestBody: Record<string, unknown> = {
			model: model.id,
			input,
			stream: true,
		};

		requestBody = this.prepareRequestBody(requestBody, model, undefined, baseUrl);

		const headers = CommonApi.prepareHeaders(apiKey, model.apiMode ?? "openai-responses", model.headers);
		if (model.authMode === "oauth" && model.owned_by?.trim().toLowerCase() === "xai" && isXaiGrokOAuthBaseUrl(baseUrl)) {
			applyXaiGrokOAuthHeaders(headers, parseModelId(model.id).baseId);
		}
		if (
			model.authMode === "oauth" &&
			isOpenAICodexOAuthProvider(model.owned_by, model.authMode, baseUrl) &&
			isOpenAICodexOAuthBaseUrl(baseUrl)
		) {
			applyOpenAICodexOAuthHeaders(headers);
		}

		const url = `${baseUrl.replace(/\/+$/, "")}/responses`;

		// Make the API request
		const response = await fetch(url, {
			method: "POST",
			headers,
			body: JSON.stringify(requestBody),
			signal,
		});

		if (!response.ok) {
			const errorText = await response.text();
			throw new Error(`OpenAI Responses API request failed: [${response.status}] ${response.statusText}\n${errorText}`);
		}

		if (!response.body) {
			throw new Error("No response body from OpenAI Responses API");
		}

		// Process SSE streaming response
		const reader = response.body.getReader();
		const decoder = new TextDecoder();
		let buffer = "";

		const handleLine = async function* (line: string): AsyncGenerator<{ type: "text"; text: string }> {
			if (!line.startsWith("data:")) {
				return;
			}
			const data = line.slice(5).trim();
			if (data === "[DONE]") {
				return;
			}

			try {
				const parsed = JSON.parse(data);
				const eventType = typeof parsed.type === "string" ? parsed.type : "";

				// Only handle text output events, skip reasoning/thinking events
				const textOutputEvents = ["response.output_text.delta"];

				const isTextEvent = textOutputEvents.includes(eventType) || !eventType; // Also support events without explicit type

				if (isTextEvent) {
					// Extract text from various possible locations
					const textSources = [parsed.delta, parsed.text, parsed.content, parsed.output?.[0]?.content?.[0]?.text];

					for (const textSource of textSources) {
						if (typeof textSource === "string" && textSource) {
							yield { type: "text", text: textSource };
							break;
						}
					}
				}
			} catch (e) {
				console.error("[OpenAI-Responses Provider] Failed to parse SSE chunk:", e, "data:", data);
			}
		};

		try {
			while (true) {
				const { done, value } = await reader.read();
				if (done) {
					break;
				}

				buffer += decoder.decode(value, { stream: true });
				const lines = buffer.split("\n");
				buffer = lines.pop() || "";

				for (const line of lines) {
					yield* handleLine(line);
				}
			}
			buffer += decoder.decode();
			if (buffer.length > 0) {
				for (const line of buffer.split("\n")) {
					yield* handleLine(line);
				}
				buffer = "";
			}
		} finally {
			await reader.cancel().catch(() => undefined);
			reader.releaseLock();
		}
	}
}
