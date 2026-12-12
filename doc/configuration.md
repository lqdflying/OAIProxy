# Configuration Guide

## Configuration UI

The extension provides a visual configuration interface that makes it easy to manage global settings, providers, and models without editing JSON files manually.

### Opening the Configuration UI

There are two ways to open the configuration interface:

1. **From the Command Palette**:
   - Press `Ctrl+Shift+P` (or `Cmd+Shift+P` on macOS)
   - Search for "OAIProxy: Open Configuration UI"
   - Select the command to open the configuration panel

2. **From the Status Bar**:
   - Click on the OAIProxy status bar item in the bottom-right corner of VS Code

### Workflow Example

1. **Add a Provider**:
   - Click "Add Provider" in the Provider Management section
   - Optionally choose a preset such as "Kimi (Moonshot AI)", "DeepSeek", "Z.AI / Zhipu AI", "Xiaomi MiMo", or "MiniMax"
   - If you do not use a preset, enter Provider ID: "modelscope"
   - For a manual provider, enter Base URL: "https://api-inference.modelscope.cn/v1"
   - Enter API Key: Your ModelScope API key
   - Select API Mode: "openai"
   - Click "Save"

2. **Add a Model**:
   - Click "Add Model" in the Model Management section
   - Select Provider: "modelscope"
   - Enter Model ID: "Qwen/Qwen3-Coder-480B-A35B-Instruct"
   - Configure basic parameters (context length, max tokens, etc.)
   - Click "Save Model"

3. **Use the Model in VS Code**:
   - Open GitHub Copilot Chat (`Ctrl+Shift+I` or `Cmd+Shift+I`)
   - Click the model picker in the chat input
   - Select "Manage Models..."
   - Choose "OAIProxy" provider
   - Select your configured models
   - Start chatting with the model!

### Tips & Best Practices

- **Important**: If you use the configuration UI, the global baseURL and API key become invalid.
- **Provider IDs**: Use descriptive names that match the service (e.g., "modelscope", "iflow", "anthropic", "kimi", "deepseek", "zai", "mimo", "minimax")
- **Model IDs**: Use the exact model identifier from the provider's documentation
- **Input budget safety**: Use `max_input_tokens` to advertise a smaller usable input budget to VS Code and OAIProxy preflight checks. This leaves provider-specific safety margin without changing the official `context_length` or output token request parameter.
- **Config IDs**: Use meaningful names like "thinking", "no-thinking", "fast", "accurate" for multiple configurations
- **Base URL Overrides**: Set model-specific base URLs when using models from different endpoints of the same provider
- **Save Frequently**: Changes are saved to VS Code settings immediately
- **Refresh**: Use the "Refresh" buttons to reload current configuration from VS Code settings

### Model family & System Prompts

VS Code Copilot has optimized system prompts for specific models. [Detailed introduction](https://github.com/microsoft/vscode-copilot-chat/blob/main/docs/prompts.md)

Below are the model family settings supported by Copilot:

| Model Family | General `family` | Specific Model `family` | Notes |
|---|---|---|---|
| Anthropic | 'claude', 'Anthropic'  | 'claude-sonnet-4-5', 'claude-haiku-4-5' |  |
| Gemini | 'gemini' | 'gemini-3-flash' | "github.copilot.chat.alternateGeminiModelFPrompt.enabled": true |
| xAI | 'grok-code' |  |  |
| OpenAI | 'gpt', 'o4-mini', 'o3-mini', 'OpenAI' | 'gpt-4.1', 'gpt-5-codex', 'gpt-5', 'gpt-5-mini', `!!family.startsWith('gpt-') && family.includes('-codex')`, `!!family.match(/^gpt-5\.\d+/i)` | "github.copilot.chat.alternateGptPrompt.enabled": true |

---

## Multi-API Mode

The extension supports multiple API protocols to work with various model providers. You can specify which API mode to use for each model via the `apiMode` parameter.

### Supported API Modes

1. **`azure-foundry`** - Direct Azure Foundry Chat Completions API
   - Endpoint: `/chat/completions` under the resource's `/openai/v1` base URL
   - Header: `api-key: <apiKey>`
   - Use for: Direct Azure Foundry inference endpoints (not Azure API Management gateways)

2. **`openai`** (default) - OpenAI Chat Completions API
   - Endpoint: `/chat/completions`
   - Header: `Authorization: Bearer <apiKey>`
   - Use for: Most OpenAI-compatible providers (Kimi, DeepSeek, Z.AI GLM, Xiaomi MiMo, MiniMax, ModelScope, SiliconFlow, etc.)

3. **`openai-compatible`** - Generic OpenAI-compatible gateway (chathub-compatible request shaping)
   - Endpoint: `/chat/completions`
   - Header: `Authorization: Bearer <apiKey>`
   - Use for: Gateways that proxy OpenAI models and need chathub's shaping rules. Only `model`, `messages`, `stream`, `stream_options`, `max_tokens`, `reasoning_effort`, `stop`, `tools`, `tool_choice` and the sampling fields are forwarded; other gateway-specific fields can be added through `extra`. `temperature`, `top_p`, `frequency_penalty` and `presence_penalty` are pruned for `gpt-6-astra*`, `gpt-6.2-astra*`, `gpt-6.3-astra*` and `gpt-6.1-sol*`. `max_completion_tokens` is sent as `max_tokens`, and `prompt_cache` derives a `prompt_cache_key` shared by conversations with the same system prompt.

4. **`litellm`** - LiteLLM Proxy Chat Completions API
   - Endpoint: `/chat/completions`
   - Header: `Authorization: Bearer <apiKey>`
   - Use for: LiteLLM proxy endpoints that need literal `extra_body` provider/proxy parameters

5. **`openai-responses`** - OpenAI Responses API
   - Endpoint: `/responses`
   - Header: `Authorization: Bearer <apiKey>`
   - Use for: OpenAI official Responses API (and compatible gateways like rsp4copilot)

6. **`ollama`** - Ollama native API
   - Endpoint: `/api/chat`
   - Header: `Authorization: Bearer <apiKey>` (omitted when the stored API key is exactly `ollama`)
   - Use for: Local Ollama instances

7. **`anthropic`** - Anthropic Claude API
   - Endpoint: `/v1/messages`
   - Header: `x-api-key: <apiKey>`
   - Use for: Anthropic Claude models

8. **`gemini`** - Gemini native API
   - Endpoint: `/v1beta/models/{model}:streamGenerateContent?alt=sse`
   - Header: `x-goog-api-key: <apiKey>`
   - Use for: Google Gemini models (and compatible gateways like rsp4copilot)

### Configuration Example

Mixed configuration with multiple API modes:

```json
"oaicopilot.models": [
    {
        "id": "GLM-4.6",
        "owned_by": "modelscope",
    },
    {
        "id": "llama3.2",
        "owned_by": "ollama",
        "baseUrl": "http://localhost:11434",
        "apiMode": "ollama"
    },
    {
        "id": "claude-3-5-sonnet-20241022",
        "owned_by": "anthropic",
        "baseUrl": "https://api.anthropic.com",
        "apiMode": "anthropic"
    }
]
```

### Important Notes
- The `apiMode` parameter defaults to `"openai"` if not specified.
- Azure Foundry uses `apiMode: "azure-foundry"`, its direct `...services.ai.azure.com/openai/v1` endpoint, and the `api-key` header. Configure the URL and key in Provider Management.
- LiteLLM Proxy uses `apiMode: "litellm"` when provider-specific parameters must be sent in the literal `extra_body` field.
- Fireworks, Kimi, DeepSeek, Z.AI GLM, Xiaomi MiMo, and StepFun use `apiMode: "openai"` through their OpenAI-compatible chat completions APIs.
- MiniMax supports both `apiMode: "openai"` and `apiMode: "anthropic"` for M-series models. MiniMax recommends the Anthropic-compatible endpoint for thinking and interleaved-thinking workflows.
- When using `ollama` mode, OAIProxy still needs a stored API key value. Use `ollama` as a placeholder for local Ollama if you do not want an `Authorization` header to be sent; any other value is sent as a bearer token.
- Each API mode uses different message conversion logic internally to match provider-specific formats (tools, images, thinking).

---

## Multi-Provider Guide

> `owned_by` (alias: `provider` / `provide`) in model config is used for grouping provider-specific API keys. The storage key is `oaicopilot.apiKey.<providerIdLowercase>`.

1. Open VS Code Settings and configure `oaicopilot.models`.
2. Open command center ( Ctrl+Shift+P ), and search "OAIProxy: Set OAIProxy Multi-Provider API Key" to configure provider-specific API keys.
3. Open GitHub Copilot Chat interface.
4. Click the model picker and select "Manage Models...".
5. Choose "OAIProxy" provider.
6. Select the models you want to add to the model picker.

### Provider Presets

The configuration UI lists Azure Foundry first, then OpenAI API key, OpenAI OAuth/Codex, OpenAI Compatible, TokenRouter, Anthropic, Fireworks, Kimi, DeepSeek, Z.AI GLM, Xiaomi MiMo, StepFun, and MiniMax providers. Azure Foundry stores its key as `oaicopilot.apiKey.azure-foundry`; its two Quick Setup cards use `Kimi-K2.6` and `DeepSeek-V4-Pro`.

| Provider | Provider ID | Base URL | API Mode |
|---|---|---|---|
| Azure Foundry | `azure-foundry` | `https://YOUR-RESOURCE-NAME.services.ai.azure.com/openai/v1` | `azure-foundry` |
| OpenAI (API key) | `openai` | `https://api.openai.com/v1` | `openai` |
| OpenAI OAuth (Codex) | `openai-oauth` | `https://chatgpt.com/backend-api/codex` | `openai-responses` |
| OpenAI Compatible | `openai-compatible` | `https://YOUR-GATEWAY.example.com/v1` | `openai-compatible` |
| TokenRouter | `tokenrouter` | `https://api.tokenrouter.com/v1` | `openai` |
| Anthropic | `anthropic` | `https://api.anthropic.com` | `anthropic` |
| Kimi (Moonshot AI) | `kimi` | `https://api.moonshot.ai/v1` | `openai` |
| DeepSeek | `deepseek` | `https://api.deepseek.com` | `openai` |
| Fireworks AI | `fireworks` | `https://api.fireworks.ai/inference/v1` | `openai` |
| Z.AI / Zhipu AI | `zai` | `https://api.z.ai/api/coding/paas/v4` | `openai` |
| Xiaomi MiMo | `mimo` | `https://api.xiaomimimo.com/v1` | `openai` |
| StepFun | `stepfun` | `https://api.stepfun.ai/step_plan/v1` | `openai` |
| MiniMax (OpenAI) | `minimax` | `https://api.minimax.io/v1` | `openai` |
| MiniMax (Anthropic) | `minimax-anthropic` | `https://api.minimax.io/anthropic` | `anthropic` |

Settings snippets are available in `examples/openai-responses.jsonc`, `examples/openai-chat-completions.jsonc`, `examples/openai-compatible.jsonc`, `examples/tokenrouter.jsonc`, `examples/anthropic.jsonc`, `examples/fireworks.jsonc`, `examples/zai-glm.jsonc`, `examples/mimo.jsonc`, `examples/stepfun.jsonc`, `examples/minimax-openai.jsonc`, and `examples/minimax-anthropic.jsonc`. xAI/Grok usage checks use the saved OAuth credential and report weekly subscription credit remaining. Fireworks usage checks reuse the normal provider key and report month-to-date serverless tokens across accessible accounts. StepFun usage checks reuse the normal provider key and read Step Plan Credits from `GET /step_plan/v1/usage`. OpenAI and Anthropic usage/cost checks require separate admin keys; enter those in the configuration UI's `Usage Key` field instead of adding them to `settings.json`. Anthropic cost reads the Usage and Cost Analytics API (`/v1/organizations/analytics/cost`, beta header `analytics-usage-cost-2026-08-24`, grouped by model) and falls back to the legacy `/v1/organizations/cost_report` when the analytics export has no rows yet; only the fallback reports spend from the last few hours, because the analytics export refreshes about every four hours. TokenRouter uses a separate Management Key in the `Usage Key` field and reports account credits from the Management API self-wallet endpoint. Azure Foundry inference keys do not expose usage/cost; use Azure Monitor or Cost Management with Azure RBAC. Z.AI and MiMo usage checks are shown as unavailable because their current public docs do not expose API-key usage or balance endpoints. OpenAI Compatible usage checks are also shown as unavailable because a generic gateway has no fixed public usage, balance, or cost endpoint.

### OpenAI GPT-6.3 Astra

Quick Setup provides a **GPT-6.3 Astra** API-key card. It selects `gpt-6.3-astra` in `openai-responses` mode, enables vision and tool calling, and sets `reasoning_effort` and `default_reasoning_effort` to `xhigh` with `low`, `medium`, `high`, `xhigh`, and `max` available. The preset saves `context_length: 1050000` and `max_tokens: 128000`, following the [official model specifications](https://developers.openai.com/api/docs/models/gpt-6.3-astra) and [migration guide](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.3-astra).

### OpenAI GPT-6.2 Astra

Quick Setup provides separate **GPT-6.2 Astra** API-key and **GPT-6.2 Astra (OAuth)** cards with the same provider, base URL, and `configId` layout as the GPT-6.1 Sol cards below. Both select `gpt-6.2-astra` in `openai-responses` mode, enable vision and tool calling, and set `reasoning_effort` and `default_reasoning_effort` to `xhigh` with `low`, `medium`, `high`, `xhigh`, and `max` available; the model rejects `none`. Each preset saves `context_length: 1050000` and `max_tokens: 128000`, following the [official model specifications](https://developers.openai.com/api/docs/models/gpt-6.2-astra). OpenAI's [migration guide](https://developers.openai.com/api/docs/guides/latest-model) suggests starting at `medium`; OAIProxy chooses `xhigh` for these cards. [Codex availability](https://learn.chatgpt.com/docs/models) depends on your plan and client.

For every `gpt-6.2-*` and `gpt-6.3-*` model on the Responses route, including Manual Setup rows:

- The system prompt is sent as the first `input` item with role `developer` instead of top-level `instructions`. GPT-6.2 places `instructions` after `input`, outside every cache boundary, so they would be billed uncached on every request; a leading `developer` message stays cacheable ([prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching)). The Codex client sends its base instructions the same way. The API-key route uses a `message` item with `input_text` content; the OAuth route uses the easy-input form `{ role: "developer", content: "..." }`.
- `previous_response_id` is not used. A stored response chain keeps the developer message it started with, so a changed system prompt would not reach the model; OAIProxy replays the full conversation on every request instead. The stable prefix still caches.

### OpenAI GPT-6.1 Sol

Quick Setup provides separate **GPT-6.1 Sol** API-key and **GPT-6.1 Sol (OAuth)** cards. Both select `gpt-6.1-sol` in `openai-responses` mode, enable vision and tool calling, and set `reasoning_effort` and `default_reasoning_effort` to `xhigh`. The supported choices are `low`, `medium`, `high`, `xhigh`, and `max`; `none` and `minimal` are unsupported. Each preset saves `context_length: 1050000` and `max_tokens: 128000`, following the [official model specifications](https://developers.openai.com/api/docs/models/gpt-6.1-sol). OpenAI defaults to `medium` upstream; OAIProxy explicitly chooses `xhigh` for these cards.

The API-key card uses provider `openai` at `https://api.openai.com/v1` and requests detailed reasoning summaries. The OAuth card uses provider and `configId` `openai-oauth`, so both configurations can coexist. [OAuth access](https://learn.chatgpt.com/docs/models#gpt-6.1-sol) depends on your account, rollout, and workspace settings. The public API sends the output allowance as `max_output_tokens`; the OAuth route omits that field and follows the existing [Codex request requirements](openai-oauth-cache.md).

### OpenAI Compatible

`openai-compatible` targets a generic gateway that speaks OpenAI Chat Completions. Replace the placeholder base URL with the gateway URL (include `/v1` when the gateway expects it) and save its key as `oaicopilot.apiKey.openai-compatible`. Authentication is `Authorization: Bearer`, matching chathub's compatible provider.

Request shaping follows chathub's `openaicompatible` provider:

- The body allowlist is `model`, `messages`, `stream`, `stream_options.include_usage`, `max_tokens`, `reasoning_effort`, `stop`, `tools`, `tool_choice`, plus `temperature`, `top_p`, `frequency_penalty`, and `presence_penalty` when the model accepts them. Provider-specific controls (`thinking`, `enable_thinking`, OpenRouter-style `reasoning`, `top_k`, `min_p`, `repetition_penalty`) are not sent unless you add them through `extra`.
- `temperature`, `top_p`, `frequency_penalty`, and `presence_penalty` are dropped for `gpt-6-astra*`, `gpt-6.2-astra*`, `gpt-6.3-astra*` and `gpt-6.1-sol*`: chathub prunes the GPT-6 Astra and GPT-6.1 Sol families, and OpenAI's GPT-6.3 migration guide allows most GPT-6.2 request settings to remain.
- `max_completion_tokens` on a saved row is sent as `max_tokens`.
- `reasoning_effort` is always sent top-level. When a row stores only `reasoning.effort`, that value is used instead, and the OpenRouter-style `reasoning` object is never forwarded.
- For `gpt-6.2-astra*` and `gpt-6.3-astra*` the system prompt is sent with the `developer` role instead of `system`. Models starting with GPT-6.2 place Responses `instructions` after the conversation, outside every cache boundary, and a gateway that translates Chat Completions to Responses maps `system` messages there; a `developer` message stays at the start of the input and remains cacheable. Sources: [prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching) and the [Chat Completions reference](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create).
- With `prompt_cache.enabled: true` or an explicit `prompt_cache.retention`, OAIProxy derives a `prompt_cache_key` from the model, reasoning effort, tool selection and tools, and every system/developer message. The first user message is not part of the key, so conversations that share a system prompt share one key and a new conversation can reuse the cached tools and system prompt. An explicit `prompt_cache.key` wins; `prompt_cache.enabled: false` suppresses the hint. A configured retention window is forwarded as `prompt_cache_retention` alongside the key.

Quick Setup ships **GPT-6.3 Astra** and **GPT-6.2 Astra** cards with `context_length: 1050000` and `max_tokens: 128000` (OpenAI's own limits; lower `context_length` when your gateway enforces a smaller budget); both default to `xhigh` with `low`/`medium`/`high`/`xhigh`/`max` available. Add any other gateway model through Manual Setup. Responses routing, the `Session_id` header, image generation, and video pass-through are not implemented for this mode.

### OpenAI/Codex OAuth

Quick Setup's GPT-6.2 Astra, GPT-6.1 Sol, GPT-6, and GPT-5.6 Codex cards use provider `openai-oauth`, `configId: "openai-oauth"`, `authMode: "oauth"`, and `https://chatgpt.com/backend-api/codex`. In Provider Management, use **Sign in** on the **OpenAI OAuth (Codex)** row or run **OAIProxy: Sign in to OpenAI / Codex with OAuth**. OAIProxy opens OpenAI's device page, displays the one-time device code in a modal with copy/open actions, stores the refreshable credential in VS Code SecretStorage, and refreshes it before requests. OAuth cards do not read `oaicopilot.apiKey.openai`; direct `https://api.openai.com/v1` cards continue to use the normal OpenAI API key.

The Provider Usage Check table reports Codex quota windows through the OpenClaw-compatible `https://chatgpt.com/backend-api/wham/usage` endpoint when a Codex OAuth model is configured. This route is best-effort compatibility support and may stop working if OpenAI changes it; no browser cookies or console credentials are used. OpenAI's documented ChatGPT/Codex usage and eligibility rules remain authoritative.

### Fireworks AI

Use full Fireworks model IDs with the `https://api.fireworks.ai/inference/v1` base URL. The built-in Quick Setup cards currently cover `accounts/fireworks/models/deepseek-v4-pro`, `accounts/fireworks/models/kimi-k2p7-code`, and `accounts/fireworks/models/glm-5p2`.

Fireworks enables prompt caching upstream. OAIProxy sends a stable `user` affinity value when prompt caching is enabled and preserves returned reasoning content in follow-up requests. The GLM-5.2 preset exposes the documented distinct reasoning choices `none`, `high`, and `max` in VS Code's Thinking Effort control, with `max` as the model default. Provider Usage Check uses the public accounts and `billingUsage` APIs with the normal Fireworks key.

### StepFun

The StepFun preset and the **Step 5** Quick Setup card (`step-5`) use the international Step Plan endpoint `https://api.stepfun.ai/step_plan/v1` with a Step Plan API key, stored as the `stepfun` provider key (`oaicopilot.apiKey.stepfun`). China-site Step Plan keys use `https://api.stepfun.com/step_plan/v1`; keys are not interchangeable between the two sites.

The card saves `context_length: 1024000`, `max_tokens: 64000`, vision, and tool calling, following the [Step 5 model guide](https://platform.stepfun.ai/docs/en/guides/models/step-5) and the live `/v1/models` metadata. Thinking Effort offers `low`, `medium`, `high`, `xhigh`, and `max`, with `high` selected by default. Prompt caching is automatic and provider-managed ([prompt cache guide](https://platform.stepfun.ai/docs/en/guides/developer/prompt-cache)), so OAIProxy sends no `prompt_cache_key`, `prompt_cache`, or `thinking` fields. Provider Usage Check reads Step Plan Credits from `GET /step_plan/v1/usage` with the normal StepFun key. See `examples/stepfun.jsonc`.

### Z.AI GLM-5.2

Use `glm-5.2` with the Z.AI GLM Coding Plan endpoint. The official Z.AI docs list a 1,000,000-token context window, 131,072 max output tokens, text input, reasoning/thinking support, `reasoning_effort`, and tool use. Set `reasoning_effort: "max"` and `thinking.clear_thinking: false` together with `include_reasoning_in_request: true` for preserved-thinking coding conversations.

```json
"oaicopilot.models": [
    {
        "id": "glm-5.2",
        "displayName": "GLM-5.2",
        "owned_by": "zai",
        "baseUrl": "https://api.z.ai/api/coding/paas/v4",
        "apiMode": "openai",
        "vision": false,
        "context_length": 1000000,
        "max_tokens": 131072,
        "reasoning_effort": "max",
        "supported_reasoning_efforts": ["none", "minimal", "low", "medium", "high", "xhigh", "max"],
        "default_reasoning_effort": "max",
        "thinking": {
            "type": "enabled",
            "clear_thinking": false
        },
        "include_reasoning_in_request": true,
        "toolCalling": true
    }
]
```

### MiniMax M4

MiniMax M4 should be configured with the exact model ID `MiniMax-M4`. The official MiniMax docs list a 1,000,000-token context window, a recommended 131,072-token output limit (maximum 262,144), tool use, native image/video input, and always-on adaptive thinking with `low`, `medium`, `high`, `xhigh`, and `max` effort (default `max`).

Use the Anthropic-compatible preset when you want MiniMax's recommended API path:

```json
"oaicopilot.models": [
    {
        "id": "MiniMax-M4",
        "configId": "anthropic",
        "displayName": "MiniMax M4 (Anthropic)",
        "owned_by": "minimax-anthropic",
        "baseUrl": "https://api.minimax.io/anthropic",
        "apiMode": "anthropic",
        "vision": true,
        "context_length": 1000000,
        "max_tokens": 131072,
        "reasoning_effort": "max",
        "supported_reasoning_efforts": ["low", "medium", "high", "xhigh", "max"],
        "default_reasoning_effort": "max",
        "thinking": {
            "type": "adaptive"
        },
        "include_reasoning_in_request": true,
        "toolCalling": true
    }
]
```

Use the OpenAI-compatible preset when you need a Chat Completions-compatible path:

```json
"oaicopilot.models": [
    {
        "id": "MiniMax-M4",
        "displayName": "MiniMax M4",
        "owned_by": "minimax",
        "baseUrl": "https://api.minimax.io/v1",
        "apiMode": "openai",
        "vision": true,
        "context_length": 1000000,
        "max_completion_tokens": 131072,
        "reasoning_effort": "max",
        "supported_reasoning_efforts": ["low", "medium", "high", "xhigh", "max"],
        "default_reasoning_effort": "max",
        "thinking": {
            "type": "adaptive"
        },
        "extra": {
            "reasoning_split": true
        },
        "include_reasoning_in_request": true,
        "toolCalling": true
    }
]
```

### Settings Example

```json
"oaicopilot.baseUrl": "https://api-inference.modelscope.cn/v1",
"oaicopilot.models": [
    {
        "id": "Qwen/Qwen3-Coder-480B-A35B-Instruct",
        "owned_by": "modelscope",
        "context_length": 256000,
        "max_tokens": 8192
    },
    {
        "id": "qwen3-coder",
        "owned_by": "iflow",
        "baseUrl": "https://apis.iflow.cn/v1",
        "context_length": 256000,
        "max_tokens": 8192
    },
    {
        "id": "deepseek-v4-pro",
        "owned_by": "deepseek",
        "baseUrl": "https://api.deepseek.com",
        "apiMode": "openai"
    }
]
```

---

## Multi-config for the same model

You can define multiple configurations for the same model ID by using the `configId` field. This allows you to have the same base model with different settings for different use cases.

To use this feature:

1. Add the `configId` field to your model configuration
2. Each configuration with the same `id` must have a unique `configId`
3. The model will appear as separate entries in the VS Code model picker

### Settings Example

```json
"oaicopilot.models": [
    {
        "id": "glm-4.6",
        "configId": "thinking",
        "owned_by": "zai",
        "thinking": {
            "type": "enabled"
        }
    },
    {
        "id": "glm-4.6",
        "configId": "no-thinking",
        "owned_by": "zai",
        "thinking": {
            "type": "disabled"
        }
    }
]
```

In this example, you'll have two different configurations of the glm-4.6 model available in VS Code:
- `glm-4.6::thinking` - use GLM-4.6 with thinking
- `glm-4.6::no-thinking` - use GLM-4.6 without thinking

## Connection failures

If both the model Test action and chat fail with `fetch failed`, check **Output → OAIProxy**. With debug logging enabled, `request.timing` entries distinguish a transport failure before HTTP headers from an API response. Nested error summaries in `transportError` and `request.error` include codes such as `ETIMEDOUT`, `ENETUNREACH`, and `ENOTFOUND`, without copying error messages, URLs, or headers into those summaries.

OAIProxy raises Node's address-family connection-attempt timeout to at least 5 seconds while active. A short default can abandon a slow IPv4 connection before trying an unreachable IPv6 address. This changes connection establishment, not model generation time or the 60-second model-test deadline. Existing longer values are preserved. The setting is shared by extensions in the same extension host; on deactivation OAIProxy restores its previous value only if the value has not subsequently changed. VS Code's fetch, proxy routing, certificate validation, and request cancellation remain in use.
