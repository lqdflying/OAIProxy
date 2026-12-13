# Change Log

## 0.1.64 (2026-12-13)

- Set the **GPT-6.3 Astra (OAuth)** Quick Setup card to a [Codex context window](https://learn.chatgpt.com/docs/models) of 872,000 tokens. OAIProxy reserves 128,000 tokens for output, leaving 744,000 for input. Reasoning still defaults to `xhigh`.
- The OpenAI API-key and OpenAI Compatible cards keep their 1,050,000-token context windows. Existing saved models retain their settings. To apply the new limit to a saved OAuth model, set its `context_length` to `872000` in Model Management.

## 0.1.63 (2026-12-13)

- Replace the nine OpenAI OAuth (Codex) Quick Setup cards with one **GPT-6.3 Astra** (`gpt-6.3-astra`) card. It defaults to `xhigh` reasoning and supports image input and tool calling.
- Existing saved models keep their settings, including Fast mode. To switch, add GPT-6.3 Astra from Quick Setup under **OpenAI OAuth (Codex)**. Other providers' cards stay unchanged.

## 0.1.62 (2026-12-12)

- Add GPT-6.3 Astra (`gpt-6.3-astra`) Quick Setup cards for the OpenAI API-key and OpenAI Compatible providers, with `xhigh` reasoning, a 1,050,000-token context window, 128,000 max output tokens, image input, tool calling, and prompt caching.
- Keep GPT-6.3 system prompts cacheable on the Responses route and replay the full conversation instead of chaining `previous_response_id`. The OpenAI Compatible adapter uses the `developer` role for GPT-6.3 Astra and prunes unsupported sampling controls.
- Update the English and Chinese configuration documentation and the OpenAI Compatible example.

## 0.1.61 (2026-12-06)

- Fix the MiniMax Provider Usage Check for plan keys. The row showed `general: 0 left / 0 (0% used)` because plan keys return the quota as a remaining percent with zero counts. It now shows the quota left in the short window and the weekly window with their reset times, for example `general 5h: 94% left, resets in 3h 13m; weekly: 98% left, resets in 6d 0h`.
- Show counts next to a remaining percent only when the percent confirms them, report an unlimited window as `unlimited`, and report a model outside the plan as `not in plan`.

## 0.1.60 (2026-12-06)

- Stop sending Anthropic `cache_control` markers to MiniMax's Anthropic-compatible endpoint (`https://api.minimax.io/anthropic`). MiniMax caches prompts automatically and documents `cache_control` as unsupported for MiniMax-M4, MiniMax-M3.1-Flash, and MiniMax-M3. This covers system-prompt markers, tool markers, and VS Code `cache_control` message parts, and it applies to saved models that still carry `prompt_cache.anthropic.enabled: true`.
- Remove the `prompt_cache` block from the MiniMax M4 (Anthropic) Quick Setup card.
- Update the English and Chinese documentation and the `examples/minimax-anthropic.jsonc` example.

## 0.1.59 (2026-12-06)

- Move the MiniMax Quick Setup cards from MiniMax M3 to MiniMax M4 (`MiniMax-M4`) on both the OpenAI-compatible (`https://api.minimax.io/v1`) and Anthropic-compatible (`https://api.minimax.io/anthropic`) endpoints, with a 1,000,000-token context window and a 131,072-token output limit (MiniMax's recommended value; the API maximum is 262,144).
- Add `low` through `max` Thinking Effort to both cards with `max` as the default, sent as `reasoning_effort` in OpenAI mode and `output_config.effort` in Anthropic mode. M4 always thinks and rejects `thinking.type: "disabled"`.
- Set `include_reasoning_in_request: true` on both cards, because MiniMax requires thinking to be returned in later tool-call turns.
- Update the English and Chinese documentation and the `examples/minimax-openai.jsonc` and `examples/minimax-anthropic.jsonc` examples for the new cards.
- A model saved from the previous cards keeps its `MiniMax-M3` id and settings; add the new card from Quick Setup to switch.

## 0.1.58 (2026-12-03)

- Add StepFun as a first-class provider (`stepfun`) on the international Step Plan endpoint `https://api.stepfun.ai/step_plan/v1`, with a Step 5 (`step-5`) Quick Setup card: 1,024,000-token context window, 64,000 max output tokens, image input, tool calling, and `high` reasoning effort (`low` through `max`). StepFun prompt caching is automatic, so the card sends no cache fields.
- Add a StepFun usage check that reads Step Plan Credits from `GET /step_plan/v1/usage` with the normal provider key.
- Skip all-zero usage objects in cache usage logging. StepFun attaches one to every stream chunk before the final usage, which would otherwise record a zero-token cache miss per chunk.
- Update the English and Chinese documentation and add `examples/stepfun.jsonc`.

## 0.1.57 (2026-11-20)

- Add GPT-6.2 Astra (`gpt-6.2-astra`) Quick Setup cards for the OpenAI API-key and OpenAI OAuth (Codex) providers, with `xhigh` reasoning (`low` through `max`; the model rejects `none`), a 1,050,000-token context window, and 128,000 max output tokens.
- Keep GPT-6.2 system prompts cacheable on the Responses route: every `gpt-6.2-*` model now receives the system prompt as a leading `developer` input item instead of top-level `instructions`, which GPT-6.2 places after the input where it is billed uncached on every request. These models no longer chain `previous_response_id`, because a stored chain keeps the developer message it started with; OAIProxy replays the full conversation instead.
- Send the system prompt of `gpt-6.2-astra*` with the `developer` role in the `openai-compatible` adapter. Gateway probes showed the `system` role left the system prompt uncached on every request of a growing conversation.
- Derive the OpenAI Compatible `prompt_cache_key` without the first user message, so new conversations that share a system prompt reuse the cached tools and system prompt.
- Count `developer` messages as system context in prepared-request token accounting.
- Update the English and Chinese documentation, the Codex OAuth cache notes, and the OpenAI Compatible probe notes.

## 0.1.56 (2026-11-19)

- Move the OpenAI Compatible Quick Setup card from GPT-6 Astra to GPT-6.2 Astra (`gpt-6.2-astra`). The card uses OpenAI's own limits, a 1,050,000-token context window and 128,000 max output tokens, instead of the 258,000-token compatible budget; lower `context_length` when a gateway enforces a smaller budget.
- Prune `temperature`, `top_p`, `frequency_penalty`, and `presence_penalty` for `gpt-6.2-astra*` in the `openai-compatible` adapter, following OpenAI's GPT-6.2 migration guide.
- Update the English and Chinese documentation and the `examples/openai-compatible.jsonc` example for the new card.
- A row saved from the previous card keeps its `gpt-6-astra` id and 258,000-token context; add the new card from Quick Setup or edit the row to switch.

## 0.1.55 (2026-10-30)

- Add a first-class `openai-compatible` provider for generic OpenAI Chat Completions gateways with chathub-compatible request shaping: an explicit field allowlist, sampling pruning for GPT-6 Astra and GPT-6.1 Sol, `max_tokens` output limits, top-level `reasoning_effort` including the nested `reasoning.effort` fallback, an opt-in conversation-stable `prompt_cache_key`, and a single GPT-6 Astra Quick Setup card.
- Route commit generation through the compatible adapter, keep compatible prompt-cache selection inside the adapter, and report usage checks as unsupported instead of inheriting another provider's adapter.
- Refresh the Anthropic Quick Setup cards to Claude Opus 5.5 and Claude Sonnet 5.5 with 1M context, 128K output, adaptive thinking, and `low` through `max` effort.
- Refresh the Gemini Quick Setup cards to Gemini 4 Argon, Gemini 3.8 Flash, and Gemini 3.5 Flash-Lite; the previous Gemini 3 Pro Preview card pointed at a model shut down on March 9, 2026. Point the Gemini empty-model fallback at `models/gemini-4-argon`.
- Read Anthropic cost from the Usage and Cost Analytics API and fall back to the legacy cost report when the export has no rows; the legacy window now includes the current UTC day.
- Update English and Chinese documentation and examples for the new provider, model cards, and usage behavior.

## 0.1.54 (2026-10-25)

- Preserve encrypted OpenAI Codex OAuth reasoning state across tool continuations, including full-history fallback, with conversation/account isolation and reasoning/tool ordering retained.
- Keep Codex conversation affinity stable when instructions, tools, or tool choice change while preserving stricter checks for previous-response reuse.
- Add safe replay diagnostics, exclude hidden continuation metadata from visible-thinking timing, and prevent malformed stream diagnostics from exposing raw payloads.
- Expand continuation regression coverage and document verified replay/cache behavior and the limits of latency measurements.

## 0.1.53 (2026-10-23)

- Fix GPT-6 Astra Fast Codex OAuth requests rejected with `Unsupported service_tier: fast` by translating the configured `fast` alias to the backend-compatible `priority` tier while preserving `fast` for public OpenAI API-key Responses requests.
- Clarify the Fast mode transport mapping in the preset source note and README, and add regression coverage for both Codex OAuth and public Responses request shaping.

## 0.1.52 (2026-10-23)

- Add an opt-in GPT-6 Astra Fast Codex OAuth Quick Setup card that sends `service_tier: "fast"` while retaining the Standard Astra card.
- Expose the selected OpenAI service tier in request-body diagnostics and document Fast mode usage, availability, and latency expectations.
- Add regression coverage for the Fast preset and its Codex OAuth Responses request body.

## 0.1.51 (2026-10-20)

- Harden configuration import and export: omit API keys by default, redact credential-bearing custom headers, restore matching redacted headers safely on import, validate the full payload before applying it, and roll back configuration, provider, and secret changes on failure.
- Fix Responses state handling by retaining replacement state only for missing stored responses, scoping state by provider identity, and disabling `previous_response_id` after unsupported or unrecognized fallback errors so they do not fail on every turn.
- Preserve Anthropic signed and redacted thinking blocks in their original order, honor `extra.thinking` overrides, and validate manual thinking budgets for tool continuations.
- Correct streaming edge cases across OpenAI, Responses, Anthropic, Gemini, and Ollama, including failed-stream errors and usage reporting, final unterminated SSE lines, Gemini delta/thinking accounting, and provider-specific thinking payloads.
- Add bounded destination validation, HTTPS enforcement, timeouts, response-size limits, and clearer key handling for provider usage checks; reject unsafe TokenRouter, LiteLLM, and xAI request targets.
- Fix OAuth refresh and sign-out races for OpenAI and xAI, bound xAI requests, align the Grok model-override header with the request body, and filter unsupported commit-generation models.
- Improve Ollama discovery authentication and model limits, Anthropic output-token precedence, retry cancellation, Git commit cancellation, and legacy model capability reporting.
- Expand regression coverage for adapter streams, configuration lifecycle and rollback, Responses fallback, OAuth, usage checks, token accounting, and release-adjacent request shaping.

## 0.1.50 (2026-10-19)

- Fix direct DeepSeek thinking-mode agent requests rejected with HTTP 400 by replaying `reasoning_content` for every historical assistant turn when tools are advertised, including turns without a tool call.
- Backfill an empty `reasoning_content` only when VS Code no longer supplies a reasoning part, and send empty assistant `content` for tool-call messages without visible text.
- Preserve available thinking text exactly, including surrounding whitespace, even when `include_reasoning_in_request` is false or omitted on direct DeepSeek thinking-plus-tools requests; keep the fallback scoped to the official DeepSeek endpoint.
- Document the replay requirement in English and Chinese, and add regression coverage for missing and exact reasoning, tool-call content, replay-flag handling, provider scoping, and non-tool paths.

## 0.1.49 (2026-10-18)

- Add live estimated tokens per second beside the status-bar context percentage, refreshed every 500 ms while receiving answer or thinking text.
- Keep the speed hover to one compact row with estimated output tokens, measured duration, and a short completion, cancellation, or failure label; retain the final average until the next request.
- Measure from the first output, excluding initial waiting time, hidden reasoning, and tool payloads. Use bounded tokenizer blocks with a Unicode-aware fallback without changing provider usage totals or input-budget accounting.
- Keep the newest ordinary request's context and speed together, prevent older concurrent requests from overwriting the display, and exclude connection diagnostics and internal Vision Bridge requests.
- Document the estimate's limits and add regression coverage for streaming, Unicode, cancellation, overlapping requests, cache refreshes, and responsiveness.

## 0.1.48 (2026-10-18)

- Fix premature `fetch failed` errors on slower connections by raising Node's address-family connection-attempt timeout to at least 5 seconds while OAIProxy is active, preserving existing longer values and VS Code's fetch, proxy, certificate, and cancellation handling.
- Report bounded nested transport error codes and system calls so connection timeouts, unreachable networks, and DNS failures can be diagnosed from OAIProxy logs without copying nested error messages, URLs, or headers.
- Document the shared extension-host timeout setting and its restoration on deactivation, and add regression coverage for timeout lifecycle, error summaries, streaming, retries, and cancellation.

## 0.1.47 (2026-10-02)

- Fix Grok OAuth requests rejected with HTTP 426 Upgrade Required by updating the Grok CLI compatibility version to `1.0.13`.
- Share the compatibility version between Grok chat and weekly usage requests so the two paths stay in sync.
- Strengthen request-header regression coverage and document how to resolve outdated Grok CLI version errors in OAIProxy.

## 0.1.46 (2026-10-02)

- Use the Codex CLI originator for OpenAI OAuth inference, device sign-in, token refresh, and quota requests while retaining OAIProxy's existing user agent and session/cache behavior.
- Add request-header regression coverage and document how to verify usage attribution. Live requests and cache reuse are verified; the dashboard's CLI versus Uncategorized classification still requires a separate check.

## 0.1.45 (2026-10-01)

- Add GPT-6.1 Sol Quick Setup presets for OpenAI API keys and Codex OAuth using the Responses API, with vision, tool calling, a 1,050,000-token context window, and a 128,000-token output allowance.
- Default both new presets to `xhigh` reasoning and offer `low`, `medium`, `high`, `xhigh`, and `max` while preserving existing preset defaults.
- Document API-key and OAuth setup in English and Chinese, and add regression coverage for preset metadata, reasoning selection, and Responses request shaping.

## 0.1.44 (2026-09-29)

- Prevent binary tool results from expanding into numeric JSON text; decode UTF-8 text parts, preserve supported images across provider adapters and Vision Bridge, and use bounded placeholders for unsupported binary content.
- Share semantic token accounting between Copilot callbacks and the prepared-request guard, with model-aware image estimates, configurable fallbacks, and largest-part diagnostics while retaining the existing input budget.
- Keep chat and the Language Models panel responsive during token-count bursts by caching resolved estimation settings, yielding to queued extension-host work, and replacing per-callback debug logging with summaries.
- Streamline panel initialization, fix narrow-panel layout and disposal races, and add a recoverable loading state.
- Add metadata-only request/panel timing, optional estimate-versus-usage diagnostics and opt-in calibration, regression coverage, and token-estimation documentation.

## 0.1.43 (2026-09-27)

- Fix DeepSeek LiteLLM thinking requests through Nube by omitting named or required tool choices that the vLLM backend rejects, while preserving automatic tool selection and tool definitions.
- Add regression coverage for DeepSeek thinking tool requests.

## 0.1.42 (2026-09-26)

- Add OpenAI Codex OAuth sign-in/sign-out with device-code authentication, GPT-6/GPT-5.6 Quick Setup cards, credential refresh, and Codex quota usage checks.
- Add Codex Responses compatibility handling for `store:false`, encrypted reasoning, unsupported parameter removal, and ChatHub-compatible easy-input replay items.
- Stabilize Codex prompt-cache affinity with conversation-scoped `session_id` and `x-client-request-id` headers, deterministic replay shaping, and cached-token telemetry.
- Document the OpenAI OAuth cache requirements and add regression coverage for OAuth, request shaping, provider presets, usage checks, and prompt caching.

## 0.1.41 (2026-09-24)

- Add Grok 4.7 and Grok 4.6 Quick Setup cards using xAI subscription OAuth.
- Add device-code sign-in and sign-out actions to the xAI provider row, with a single active action and clear OAuth authentication status.
- Send the Grok CLI compatibility headers required by the subscription proxy and add xAI/Grok weekly credit remaining to Provider Usage Check.
- Add regression coverage and documentation for Grok OAuth setup, proxy compatibility, authentication state, and weekly usage checks.

## 0.1.40 (2026-09-23)

- Add a Kimi K3 Quick Setup card for the Nube-backed LiteLLM gateway with 1M context, vision, tools, and max reasoning defaults.
- Synchronize the LiteLLM example configuration and preset regression coverage, and document `UPSTREAM_NUBE_URL` and `NUBE_API_KEY` for future Nube validation.

## 0.1.39 (2026-09-22)

- Add MiMo V2.6 Pro and MiMo V2.6 Flash Quick Setup cards with Xiaomi's official 1M context, 131,072-token output, multimodal, thinking, and tool-calling defaults.
- Add regression coverage for the new MiMo V2.6 preset metadata and saved source documentation links.

## 0.1.38 (2026-09-22)

- Preserve empty `reasoning_content` and assistant content fields for DeepSeek LiteLLM tool histories when thinking mode is enabled, preventing Nube's vLLM gateway from rejecting turns that produced no visible reasoning tokens.
- Add safe request diagnostics for assistant reasoning-field presence and regression coverage for DeepSeek thinking history.

## 0.1.37 (2026-09-22)

- Fix the first LiteLLM/Nube GLM-5.3 and GLM-5.3-Flash agent request by omitting explicit `thinking` fields that the vLLM backend rejects for named tool calls.
- Sanitize legacy saved GLM configurations, retain upstream-default thinking and reasoning effort, and add regression coverage plus updated LiteLLM examples.

## 0.1.36 (2026-09-16)

- Replace the direct Z.AI GLM-5.2 Quick Setup card with concise GLM-5.3 and GLM-5.3-Flash cards using the existing GLM Coding Plan endpoint.
- Configure both models with 1M context, 131,072 max output tokens, mandatory thinking, preserved reasoning history, streaming tool calls, and low/high/max reasoning effort with max selected by default; enable vision for Flash.
- Preserve existing saved models and other providers' GLM cards, and update the Z.AI documentation and sample configuration.
- Add regression coverage for preset defaults, example consistency, reasoning effort choices, and OpenAI-compatible request construction.

## 0.1.35 (2026-09-16)

- Add LiteLLM Quick Setup presets for GLM-5.3-Flash, GLM-5.3, DeepSeek-V4.1-Flash, and Qwen3.8-27B with documented context, output, thinking, reasoning, tool, and vision settings.
- Remove the LiteLLM Kimi-K3, DeepSeek-V4-Flash, and GLM-5.2 Quick Setup cards and update the sample configuration while preserving existing saved models.
- Preserve the `low` reasoning effort for LiteLLM DeepSeek-V4.1-Flash and retain legacy effort mappings for older saved DeepSeek configurations.
- Document Nube probe configuration and the DeepSeek gateway limitation: automatic tool selection works with thinking, while named and required tool choices are rejected.
- Verify provider-reported cache hits and streamed usage forwarding for all five remaining LiteLLM presets, and add regression coverage for preset defaults and request construction.

## 0.1.34 (2026-09-10)

- Update the direct DeepSeek Flash Quick Setup card to use `deepseek-flash`, with vision, tool calling, a 1M context window, and a 384K output limit.
- Enable thinking with `max` reasoning by default and offer `low`, `high`, and `max` effort choices while preserving existing saved models and third-party DeepSeek cards.
- Fix direct DeepSeek Flash effort normalization so `low` stays `low`, and map compatibility aliases according to the current official API documentation.
- Update English/Chinese reasoning documentation and add regression coverage for preset defaults, effort mapping, and request construction.

## 0.1.33 (2026-08-26)

- Distinguish a latest provider response with unavailable cache telemetry from a confirmed cache miss, so the OAIProxy status no longer presents an older hit as the current response state.
- Preserve the last confirmed cache hit separately and show its hit rate and observation timestamp when the latest response omits cache-token details.
- Record unavailable cache telemetry as an explicit `cache.usage` status and add cross-provider regression coverage for the updated cache display behavior.

## 0.1.32 (2026-08-26)

- Add Azure Foundry as a first-class direct provider using `/openai/v1` Chat Completions and `api-key` authentication, with first-position Provider Management and Quick Setup ordering.
- Add Azure Foundry Quick Setup cards for Kimi K2.6 and DeepSeek V4 Pro with verified context/output limits, vision, tool calling, and high/max reasoning defaults.
- Preserve Azure Foundry automatic model caching without unsupported `thinking`, `prompt_cache_key`, or `prompt_cache_retention` fields, and surface returned cached-token usage through existing cache telemetry.
- Document direct-endpoint setup, Azure Monitor/Cost Management usage guidance, credential-safe future probe procedures, and English/Chinese configuration details with regression coverage.

## 0.1.31 (2026-08-20)

- Add TokenRouter Management Key credit checks through the public Management API self-wallet endpoint, with dedicated usage-key handling, UI labels, docs, and regression coverage.

## 0.1.30 (2026-08-20)

- Add TokenRouter as a first-class OpenAI-compatible provider with provider-specific API-key storage, management presets, configuration documentation, and an explicit unavailable status when no public key-scoped usage endpoint is documented.
- Add TokenRouter Quick Setup cards for DeepSeek V4 Pro 0813, Qwen3.8-Max, Kimi K3, and GLM-5.3 with documented model IDs, context/output limits, vision, tool, thinking, reasoning-effort, and prompt-cache settings.
- Add TokenRouter examples and regression coverage for provider selection, usage handling, model presets, reasoning effort, request shaping, and cache telemetry.
- Fix expired OpenAI Responses memory entries so their expiry is reported before cleanup while stale entries are still removed.

## 0.1.29 (2026-08-11)

- Fix Copilot Session Info context usage for OAIProxy models by emitting normalized provider token counts from OpenAI/LiteLLM Chat Completions, OpenAI Responses, Anthropic, Gemini, and Ollama streams while suppressing cancelled or failed responses.
- Replace the retired LiteLLM GLM-5.1 and Qwen3.5 122B A10B Quick Setup presets with DeepSeek V4 Flash, GLM-5.2, and Kimi K3 using documented context, output, reasoning, vision, and tool parameters.
- Preserve provider cache and reasoning-token details in Copilot usage metadata, exclude that metadata from OAIProxy's local prompt estimate, and add cross-provider regression coverage.

## 0.1.28 (2026-08-04)

- Set the DeepSeek V4 Pro and V4 Flash Quick Setup cards to use `max` as the default reasoning effort while retaining `high` as an available choice.
- Record the official DeepSeek Thinking Mode source and add regression coverage for both preset defaults.

## 0.1.27 (2026-07-18)

- Add a Kimi K3 Quick Setup preset using Moonshot's official model ID and endpoint, 1M-token context, 131,072-token default output reserve, vision and tool support, always-on max reasoning, preserved reasoning history, and automatic prompt caching.
- Update the Kimi example and add regression coverage for K3 preset metadata and OpenAI-compatible request shaping.
- Document the VS Code 1.128+ BYOK utility-model requirement, the `copilot` and `mainAgent` routing choices, and explicit utility-model override precedence in the English and Chinese READMEs.

## 0.1.26 (2026-07-15)

- Add per-model `Test` and `Test all` actions to Model Management with inline status, failure details, elapsed time, and bounded parallel execution.
- Exercise each model's saved provider configuration through the normal request pipeline with silent credential handling, a 60-second timeout, cancellation, and isolated diagnostic state.
- Add regression coverage and documentation for diagnostic execution, concurrent result reporting, and credential-safe error messages.

## 0.1.25 (2026-06-24)

- Fix the VS Code 1.126 model picker failing to open by removing the retired object-valued language-model category metadata.
- Mark OAIProxy models as user-selectable BYOK models using the current VS Code proposed API contract.
- Add regression coverage for VS Code 1.126-compatible picker metadata and document the still-open upstream Thinking Effort forwarding bug.

## 0.1.24 (2026-06-20)

- Add Fireworks GLM-5.2 Thinking Effort choices for the documented `none`, `high`, and `max` tiers, with `max` as the preset default.
- Normalize legacy intermediate effort aliases to the nearest Fireworks-supported GLM-5.2 tier and add preset/reasoning regression coverage.
- Accept Copilot's proposed per-request `modelOptions.reasoningEffort` forwarding while retaining `modelConfiguration.reasoningEffort` compatibility, so OAIProxy is ready for the upstream extension-provider fix.
- Document the active VS Code extension-contributed model forwarding bug and its official issue/PR for future compatibility checks.

## 0.1.23 (2026-06-20)

- Add Fireworks AI as a first-class OpenAI-compatible provider with dedicated API-key storage, Provider Management support, documentation, examples, and regression coverage.
- Add Fireworks Quick Setup presets for DeepSeek V4 Pro, Kimi K2.7 Code, and GLM-5.2 using official serverless model IDs, context/output limits, tool and vision capabilities, and preserved reasoning content.
- Add Fireworks prompt-cache session affinity and cached-token telemetry, verified against live multi-turn requests across all three presets.
- Add Fireworks month-to-date serverless token usage checks through the public accounts and `billingUsage` APIs using the normal provider API key.

## 0.1.22 (2026-06-17)

- Add an OAIProxy preflight token-budget guard that blocks oversized Copilot requests before contacting the provider and tells users to run `/compact`, start a new chat, or remove large context.
- Add `max_input_tokens` model configuration support so providers can advertise a conservative VS Code/OAIProxy input budget without changing official `context_length` or upstream output token parameters.
- Update Kimi K2.7 Code Quick Setup and sample config with a conservative `max_input_tokens` safety budget to encourage compaction before Moonshot's 256K provider limit.

## 0.1.21 (2026-06-17)

- Add Z.AI GLM-5.2 Quick Setup and provider presets using the official Coding Plan endpoint, 1M context, 131,072 max output tokens, tool support, preserved thinking, and documented reasoning effort values.
- Forward Z.AI/OpenAI-compatible `thinking.clear_thinking` and GLM-5.2 `reasoning_effort` settings, including VS Code Thinking Effort defaults for `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, and `max`.
- Improve OpenAI-compatible chat streaming so final `choice.message` content/tool calls can be parsed, preserved thinking is no longer fabricated when absent, and debug logs retain summarized non-empty content, reasoning, and tool-call chunks without exposing raw payloads.
- Add Z.AI examples, docs, unsupported usage-check handling, and regression coverage for GLM-5.2 request shaping, presets, reasoning effort, and streaming fallback behavior.

## 0.1.20 (2026-06-12)

- Add Kimi K2.7 Code to Quick Setup with official Moonshot/Kimi model metadata, including the 256K context window, 32K output limit, tool support, vision support, and default always-on thinking behavior.
- Update the Kimi settings example to use `kimi-k2.7-code` without sending explicit thinking or sampling fields.

## 0.1.19 (2026-06-10)

- Add a README and Marketplace demo GIF showing the OAIProxy configuration workflow.

## 0.1.18 (2026-06-10)

- Add a Quick Setup Provider Status filter so preset cards can be narrowed to `Configured`, `Provider Ready`, `Key Needed`, or `Provider Needed` while composing with search, provider, and category filters.

## 0.1.17 (2026-06-10)

- Simplify the Model Management table by hiding the optional Config ID column while preserving internal `id::configId` handling for duplicate model variants.

## 0.1.16 (2026-06-10)

- Add LiteLLM Quick Setup presets for GLM-5.1 and Qwen3.5-122B-A10B with documented context, output, thinking, vision, and tool defaults, and save official source-note links in every Quick Setup generated model JSON.

## 0.1.15 (2026-06-10)

- Add LiteLLM as a first-class provider/API mode with OpenAI-compatible chat transport, provider-specific `extra_body` request shaping, and LiteLLM-aware cache telemetry.
- Add a LiteLLM provider preset using a remote HTTPS sample base URL and a Kimi K2.6 Quick Setup preset with thinking enabled through `extra_body`.
- Add Manual Setup support and examples for `extra_body` JSON so LiteLLM proxy options can be sent without legacy temperature-style defaults.
- Add LiteLLM usage-check support for public key-info endpoints when a separate usage/admin key is configured.
- Fix prompt-cache logging so LiteLLM requests and cache usage are both labeled `apiMode: "litellm"` while reusing the OpenAI stream parser.

## 0.1.14 (2026-06-08)

- Add Quick Setup provider-state badges for unconfigured presets: `Provider Needed`, `Key Needed`, `Provider Ready`, and `Configured`.
- Keep `Add Selected` clickable for selected presets, but block the add with a clear popup when provider setup or provider API key is missing.
- Add Xiaomi MiMo `mimo-v2.5` and `mimo-v2-flash` presets, and update `mimo-v2.5-pro` to Xiaomi's documented 128K output limit.
- Improve Quick Setup preset card readability and layout in Tokyo Night and similar themes by using high-contrast card text and moving status/actions below the model title.

## 0.1.13 (2026-06-08)

- Redesign Add Model around Quick Setup presets with multi-select add/remove, configured/ready state actions, best-practice model parameters, context limits, and an advanced customize path.
- Add predefined provider/model presets for OpenAI, Anthropic, Kimi, DeepSeek, Xiaomi MiMo, MiniMax, Gemini, and Ollama, including MiniMax Anthropic cache-control defaults and MiMo limited to `mimo-v2.5-pro`.
- Keep Provider Management data local to each VS Code instance instead of writing hidden `__provider__...` model rows into synced JSON settings, while migrating old hidden provider rows out of `oaicopilot.models`.
- Save Quick Setup models as real model JSON with effective provider URL/API mode, preserve manual custom model setup, and show a clear Provider Management setup reminder when synced inherited models are used on a new VS Code instance without local provider config.
- Simplify Model Management by removing legacy Temperature, Top P, and Delay columns, and add batch model removal from Quick Setup.
- Update OAIProxy branding in the status bar to use `$(server-process)`, remove the logo image from the token usage hover, and add the OAIProxy sample screenshot to the extension README pages.

## 0.1.12 (2026-06-07)

- Add a Copilot-style OAIProxy token usage status hover with context/input budget totals and explicit System / Project Context, User Prompt, Conversation, Tool Definitions, Tool Calls / Results, Images / Binary, and Reasoning token buckets.
- Show provider-reported prompt cache status and hit rate in the token usage hover, including latest cross-model telemetry when switching models.
- Keep the token usage status item compact and make clicks open the OAIProxy Configuration UI instead of dumping token details.
- Improve Provider Management and Provider Usage Check responsiveness so narrow panels fold into labeled card rows instead of overflowing wide tables.
- Add regression coverage for token usage categorization, hover formatting, and provider cache hit-rate telemetry.

## 0.1.11 (2026-06-04)

- Add MiniMax M3 examples and documentation for both Anthropic-compatible and OpenAI-compatible endpoints.
- Forward supported video data parts to MiniMax-compatible providers as OpenAI `video_url` content or Anthropic `video` blocks.
- Add debug-log summaries for video payloads and regression coverage for MiniMax M3 request shaping, video conversion, and provider presets.

## 0.1.10 (2026-06-02)

- Fix Configuration UI provider API key saves so blank provider key fields preserve the existing saved key instead of clearing it.
- Add an explicit provider `Clear Key` action and refresh language model registration after Configuration UI saves.
- Add regression coverage for provider API key storage, preserve, and clear behavior.

## 0.1.9 (2026-06-01)

- Fix Copilot model selector context badges for near-million-token model settings such as DeepSeek `1048576` by advertising a decimal-million display context while keeping request generation limits unchanged.

## 0.1.8 (2026-06-01)

- Fix VS Code 1.122+ Thinking Effort picker compatibility by always advertising a resolved default reasoning effort for configurable models.
- Add Thinking Effort enum descriptions so the model picker matches VS Code's current schema expectations.

## 0.1.7 (2026-05-30)

- Replace the initial status bar `# Ready` label with `OAIProxy Ready` while keeping token usage display behavior unchanged.

## 0.1.6 (2026-05-27)

- Add explicit Xiaomi MiMo usage-check handling so the configuration UI shows MiMo usage as unavailable until Xiaomi documents a public API-key usage endpoint.
- Add a provider rule requiring new providers to check and document official usage/balance/cost API support.
- Add automatic VS Code Thinking Effort support for Claude Sonnet 4.6, mapping picker selections to Anthropic `output_config.effort` with adaptive thinking enabled.
- Add safe request-body debug summaries for reasoning, thinking, and output-config fields so plugin logs can verify effort settings without exposing raw prompts.
- Clean up existing lint violations and keep the release build passing compile and lint.

## 0.1.5 (2026-05-27)

- Add a Xiaomi MiMo provider preset using the official OpenAI-compatible endpoint.
- Add MiMo example settings for `mimo-v2.5-pro`, `mimo-v2.5`, and `mimo-v2-flash`.
- Document MiMo thinking-mode setup, provider-managed prompt cache behavior, and model capability notes.
- Add regression coverage for the MiMo preset, MiMo thinking request-body pass-through, and MiMo-style cached token telemetry.

## 0.1.4 (2026-05-26)

- Keep enhanced OpenAI Responses cache telemetry so `cache.usage` logs include `input_tokens_details.cached_tokens` as `cachedTokens`.
- Recognize direct provider `cached_tokens` usage fields for future cache investigations.

## 0.1.3 (2026-05-26)

- Republish the 0.1.2 provider cache and OpenAI fixes under a new Marketplace version after the wrong 0.1.2 VSIX was uploaded.
- No runtime changes from the corrected 0.1.2 GitHub release artifact.

## 0.1.2 (2026-05-26)

- Add provider-safe prompt/KV cache telemetry and request shaping for OpenAI, Anthropic, DeepSeek, Kimi, MiniMax, and Gemini-compatible usage payloads.
- Add Anthropic cache-control support for stable system/tool prefixes and explicit `cache_control` message markers.
- Add OpenAI Responses `previous_response_id` memory reuse when Copilot Chat does not preserve provider state markers.
- Harden official OpenAI API key validation and debug logging so malformed keys and cache/state fields are visible without logging raw prompts or secrets.
- Add separate OpenAI Responses and Chat Completions sample settings, with four-space JSONC formatting across provider examples.
- Fix official OpenAI GPT-5.x Chat Completions requests with tools by omitting unsupported `reasoning_effort` while leaving Responses mode unchanged.

## 0.1.1 (2026-05-25)

- Add OpenAI and Anthropic provider presets, examples, and configuration documentation.
- Add provider balance/usage checks for DeepSeek, Kimi/Moonshot, MiniMax, OpenAI, and Anthropic.
- Add a standalone Provider Usage Check table that lists configured supported providers dynamically with credit, token, or cost usage status.
- Store OpenAI and Anthropic usage/admin keys separately from normal chat API keys.
- Package the GA VSIX artifact for manual Marketplace publication.

## 0.1.0 (2026-05-15)

- Optimize Vision Bridge requests so the vision model receives only a minimal fixed image-description prompt plus the image, avoiding the full Copilot chat prompt and history.
- Add Vision Bridge metadata logging for cache hit/miss, image size, MIME type, prompt length, selected vision model, and generated description length without logging raw image payloads.
- Summarize request message and request body debug logs globally to avoid dumping full prompts, tools, histories, and image data into OAIProxy logs.
- Reduce streaming debug log volume by omitting routine per-token chunks and retaining only start/done, usage, finish, and error metadata.

## 0.0.9 (2026-05-15)

- Fix API key setup from VS Code's Language Models panel for provider-specific models such as Kimi and MiniMax: Configure now saves to `oaicopilot.apiKey.<provider>` when models use a custom `baseUrl`.
- Keep the generic OAIProxy API key path available for models that do not use a provider-specific `baseUrl`.

## 0.0.8 (2026-05-15)

- Add Vision Bridge for text-only models: models explicitly configured with `"vision": false` can accept images by describing them through a configured `"vision": true` OAIProxy model before forwarding text to the target model.
- Cache Vision Bridge descriptions in-session with a SHA-256 keyed LRU cache to avoid repeatedly describing the same image.
- Fix Vision Bridge model advertisement and model selection so bridge-enabled text models expose image input and multi-config setups select the correct vision-capable variant.
- Fix API key lookup after configuring OAIProxy from VS Code's Language Models panel: provider requests now check the generic `oaicopilot.apiKey` before prompting for a provider-specific key.
- Restructure documentation by moving detailed guides under `doc/`, adding Chinese guide translations, documenting Vision Bridge, and correcting `family` default references to `OAIProxy`.

## 0.0.7 (2026-05-14)

- Fix XML `<think>` block streaming so visible text before and after thinking tags is preserved.
- Fix OpenAI Responses API duplicate final text handling when deltas and done events both include output content.
- Fix provider edge cases across Anthropic, Ollama, retry handling, logging, token estimates, and Git commit utilities.
- Harden user model normalization and shared configuration parsing.

## 0.0.6 (2026-05-14)

- Update packaged MIT license copyright attribution for OAIProxy.

## 0.0.2 (2026-05-14)

- Log extension lifecycle events to the OAIProxy VS Code Output channel on install, update, and activation.

## 0.0.1 (2026-05-14)

- Rebrand extension identity to OAIProxy (`lqdflying.oaiproxy`) with `oaiproxy` language model provider and command IDs.
- Keep existing `oaicopilot.*` settings keys for configuration compatibility.
- Add configurable tool-calling capability per model to avoid Agent optimized tool selection latency for non-Agent chat models.
- Fix DeepSeek reasoning effort visibility by defaulting DeepSeek models to `high` and `max`.
- Fix request cancellation handling so stopped requests do not report as failed chat requests.

The entries below are inherited from upstream before the OAIProxy fork.

## 0.3.6 (2026-04-24)

- Feat: Add `xhigh` and `max` reasoning effort options for DeepSeek-V4.
- Feat: Add structured logging system with `oaicopilot.logLevel` configuration. Logs are written to `~/.copilot/oaicopilot/logs/`. Default is 'off' (no logging).
- Fix: Remove dependency on GitHub Copilot Chat extension.

## 0.3.5 (2026-04-16)

- Feat(openai-responses): Add `prompt_cache_key` to enable OpenAI prompt caching.
- Feat(openai): Support `reasoning` field as thinking content in streaming responses.
- Feat: Remove `<think>` tags from generated commit messages.
- Fix(anthropic): Handle SSE `data:` lines without space after colon.
- Fix: Retry with exponential backoff instead of fixed interval.
- Fix: Fall back to generic API key when provider-specific key is missing in commit message generation.

Thanks for your contributing:
  - @ODtian [PR #167](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/167).
  - @270556660 [PR #176](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/176).
  - @ruokuanwu [PR #179](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/179).
  - @TooYoungTooSimp [PR #185](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/185).

## 0.3.4 (2026-03-10)

- Feat: Re-enable the token usage status bar because VS Code's native statistics are inaccurate for BYOK providers.

## 0.3.3 (2026-03-06)

- Feat: Add openai-responses API support for commit message generation.
- Feat: Add Ollama API support for commit message generation.
- Feat: Remove token usage status bar and simplify configuration UI access.
- Feat: Reduce system prompts for commit message generation to improve efficiency.

## 0.3.2 (2026-03-04)

- Feat: Group models under "OAICopilot" provider with detail labels.
- Feat: Add configurable commit message system prompt via `oaicopilot.commitSystemPrompt` setting.
- Feat: Supports retry when fetch failed.
- Fix: Handle empty tool call arguments for parameterless tools.
- Fix: Remove flex layout in config view table to avoid misalignment issues.
- Fix: Remove headers from provider update logic in configuration UI.

Thanks for your contributing:
  - @pzhlkj6612 [PR #154](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/154).
  - @mangjuned [PR #151](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/151).
  - @pzhlkj6612 [PR #147](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/147).
  - @AAAkater [PR #141](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/141).

## 0.3.1 (2026-01-29)

- Feat: Support custom headers in model listing requests.
- Feat: Add custom headers field to provider configuration UI.

Thanks to:
  - @matchs for contributing the [PR #136](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/136).

## 0.3.0 (2026-01-28)

- Feat: Add configurable `read_file` tool line limit with new `oaicopilot.readFileLines` setting.
- Feat: Add config import/export on configuration UI.
- Doc: Enhance temperature parameter documentation with detailed usage guidelines.

## 0.2.6 (2026-01-23)

- Feat(ollama): Add Ollama model fetching support via `/api/tags` endpoint.
- Feat(gemini): Add apiMode-aware model discovery with Gemini support via `fetchGeminiModels()`.

Thanks to:
  - @matchs for contributing the [PR #127](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/127).

## 0.2.5 (2026-01-19)

- Fix: Prevent simultaneous `max_tokens` and `max_completion_tokens` configuration to avoid API conflicts.
- Feat(openai-responses): Add stateful `previous_response_id` support for conversation continuity.
- Feat: Add `oaicopilot.commitLanguage` configuration for commit messages. Users can now select from 14 supported languages via the settings interface.

Thanks to:
  - @matchs for contributing the [PR #118](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/118).
  - @Andy963 for contributing the [PR #119](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/119).

## 0.2.4 (2026-01-15)

- Feat(openai-responses): enhance streaming response handling.

## 0.2.3 (2026-01-14)

- Fix(anthropic): avoid double /v1 suffix when baseUrl already includes version.
- Refactor: update `OpenAI responses` interface and supports Volcengine provider.
- Feat: add model `family` and system prompts documentation to README. (Include: Anthropic, Gemini, xAI, OpenAI)
- Refactor: simplify temperature handling in API implementations. Now You can delete `temperature` in request.

Thanks to @matchs for contributing the [PR #111](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/111).

## 0.2.2 (2026-01-12)

- Feat: Add git commit message generation button on Souce Control Panel
- Feat(thinking): show reasoning summaries in Copilot (OpenAI Responses + Gemini)
- Fix: add default thinking content for empty reasoning
- Fix: add conditional reasoning token counting on statusBarItem

Thanks to @Andy963 for contributing the [PR #104](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/104).

## 0.2.1 (2026-01-04)

Thanks to @Andy963 for contributing the [PR #89](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/89):

- Feat: Add OpenAI Responses API mode (`apiMode: "openai-responses"`, endpoint `/responses`).
- Feat: Add Gemini native API mode (`apiMode: "gemini"`, endpoint `.../v1beta/models/{model}:streamGenerateContent?alt=sse`).
- Fix: Preserve Gemini `thoughtSignature` for tool-calling follow-up requests (required by newer Gemini thinking models).
- Fix: Accept `provider` / `provide` as aliases of `owned_by` in `oaicopilot.models`.
- Fix: Anthropic mode sends `anthropic-version: 2023-06-01` and includes request URL in errors for easier relay debugging.

## 0.2.0 (2025-12-25)

- Fix: [Text content blocks must be non-empty on Anthropic api](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/79)
- Fix: [Edit modelId and providerId on configuration UI.](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/85)

## 0.1.9 (2025-12-24)

- Feat: [Make top_p optional in request body.](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/81)
- Feat: [Add Model-specific delay configuration.](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/74)
- Feat: [Add Model Configuration UI](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/68)
- Enhanced `oaicopilot.models` configuration including:
  - `delay`: Model-specific delay in milliseconds between consecutive requests. If not specified, falls back to global `oaicopilot.delay` configuration.
- New Command `OAICopilot: Open Configuration UI`.

## 0.1.8 (2025-12-17)

- Feat: [Add Ollama /api/chat](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/65)
- Feat: [Add Anthropic /v1/messages](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/60)
- Enhanced `oaicopilot.models` configuration including:
  - `apiMode`: API mode: 'openai' (Default) for API (/v1/chat/completions), 'ollama' for API (/api/chat), 'anthropic' for API (/v1/messages).

## 0.1.7 (2025-12-10)

- Feat: [Expand oaicopilot.retry to handle other type of errors](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/62)
- Fix: [Add buffer for think content](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/61)
- Add `oaicopilot.retry` configuration including:
  > Retry configuration for handling api errors like [429, 500, 502, 503, 504].
  - `status_codes`: Additional HTTP status codes that will be merged. Default is [429, 500, 502, 503, 504].

## 0.1.6 (2025-12-08)

- Feat: [Сontext window state in statusBar](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/59)

## 0.1.5 (2025-12-05)

- Fix: [Deepseek v3.2 reasoning tool call failed](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/54)
- Enhanced `oaicopilot.models` configuration including:
  - `include_reasoning_in_request`: Whether to include reasoning_content in assistant messages sent to the API. Support deepseek-v3.2 or others.

## 0.1.4 (2025-11-03)

- Feat: [Add headers support](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/31)
- Feat: [Add displayName option for models in Copilot interface](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/32)
- Enhanced `oaicopilot.models` configuration including:
  - `displayName`: Display name for the model that will be shown in the Copilot interface.
  - `headers`: Custom HTTP headers to be sent with every request to this model's provider (e.g., `{"X-API-Version": "v1", "X-Custom-Header": "value"}`).

## 0.1.3 (2025-10-31)

- Fix: [Forces a prompt to set the default API key every time VS Code starts](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/30)

## 0.1.2 (2025-10-29)

- Feat: [add support for extra configuration parameters](https://github.com/JohnnyZ93/oai-compatible-copilot/pull/28)
- Enhanced `oaicopilot.models` configuration including:
  - `extra`: Extra request parameters that will be used in /chat/completions.

## 0.1.1 (2025-10-28)

- Fix: Cannot change apiKey when the `oaicopilot.models` have no baseUrl.

## 0.1.0 (2025-10-28)

- Feat: [Add request delay to prevent 429 Errors](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/24)
- Fix: [Not Asking for Key when add new provider](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/26)
- Add `oaicopilot.delay` configuration: Fixed delay in milliseconds between consecutive requests. Default is 0 (no delay).

## 0.0.9 (2025-10-27)

- Feat: [Add Retry Mechanism for Model 429 Errors](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/24)
- Fix: [Thinking block not end and show in new chat](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/25)
- Add `oaicopilot.retry` configuration including:
  > Retry configuration for handling api errors like [429, 500, 502, 503, 504].
  - `enabled`: Enable retry mechanism for api errors. Default is true.
  - `max_attempts`: Maximum number of retry attempts. Default is 3.
  - `interval_ms`: Interval between retry attempts in milliseconds. Default is 1000 (1 seconds).

## 0.0.8 (2025-10-21)

- Fix: [LLM output missing `<`](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/19)
- Remove inline tool call response processing, significantly accelerating model response speed.

## 0.0.7 (2025-10-15)

- Feat: [`<think>` block is not detected properly for Perplexity Sonar models](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/21)
- Update VS Code proposed api version.

## 0.0.6 (2025-10-10)

- Feat: [OpenAI use `max_completion_tokens` instead of `max_tokens` for GPT-5](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/19)
- Enhanced `oaicopilot.models` configuration including:
  - `max_completion_tokens`: Maximum number of tokens to generate (OpenAI new standard parameter)
  - `reasoning_effort`: Reasoning effort level (OpenAI reasoning configuration)


## 0.0.5 (2025-10-09)

- Feat: [GLM 4.6 - no thinking tags](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/15)
- Feat: [Multi-config for the same model](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/18)
- Enhanced `oaicopilot.models` configuration including:
  - `configId`: Configuration ID for this model. Allows defining the same model with different settings (e.g. 'glm-4.6::thinking', 'glm-4.6::no-thinking')
  - `thinking`: Thinking configuration for Zai provider
    - `type`: Set to 'enabled' to enable thinking, 'disabled' to disable thinking

## 0.0.4 (2025-09-23)

- Fix: [Base url should be model specific](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/4)
- Fix: [Set the effort variable of the reasoning model](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/5)
- Fix: [Allow setting a custom model 'family'](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/8)

## 0.0.3 (2025-09-18)

- Now you can see the model reasoning content in chat interface.
  > ![thinkingPartDemo](./assets/thinkingPartDemo.png)
- Fix: [Thinking Budget #2](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/2)
- Fix: [iflow api key no response was returned #1](https://github.com/JohnnyZ93/oai-compatible-copilot/issues/1)

## 0.0.2 (2025-09-18)

- Deleted settings including:
  - `oaicopilot.enableThinking`
  - `oaicopilot.maxTokens`
  - `oaicopilot.temperature`
  - `oaicopilot.topP`
- Enhanced `oaicopilot.models` configuration with support for per-model settings including:
  - `max_tokens`: Maximum number of tokens to generate
  - `enable_thinking`: Switches between thinking and non-thinking modes
  - `temperature`: Sampling temperature (range: [0, 2])
  - `top_p`: Top-p sampling value (range: (0, 1])
  - `top_k`: Top-k sampling value
  - `min_p`: Minimum probability threshold
  - `frequency_penalty`: Frequency penalty (range: [-2, 2])
  - `presence_penalty`: Presence penalty (range: [-2, 2])
  - `repetition_penalty`: Repetition penalty (range: (0, 2])
- Improved token estimation algorithm with better support for Chinese characters
- Enhanced multi-modal message handling for image and text content

## 0.0.1 (2025-09-16)

- Initial release
