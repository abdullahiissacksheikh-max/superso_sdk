import { AIProviderName, MessageRole } from './enums.js';

/**
 * Domain types for the AI SDK. Prefixed where a bare name would collide
 * with another `@superso/sdk` module already re-exported from the package
 * root (`AIProvider`/`AIProviderError` — plain `Provider`/`ProviderError`
 * are already claimed by the Notification module; `AITimeoutError` —
 * plain `TimeoutError` is already claimed by the Realtime module).
 */

/** docs/ai.md "Chat Completions" — one message in a conversation turn (identical to the backend's `ChatMessage` DTO). */
export interface ChatMessage {
  role: MessageRole;
  content: string;
}

/**
 * A single completion choice. docs/ai.md's example response wraps the
 * assistant message in a `choices[]` array (`{ index, message,
 * finish_reason }`, OpenAI-style). The actual backend
 * (`backend/internal/modules/ai/dto/dto.go`'s `ChatResponse`, confirmed by
 * reading `handler/sdk_handler.go`) returns a single flat `message` field
 * instead — no `id`, no `choices` array, no `finish_reason`. `Choice` is
 * synthesized client-side (see `client.ts`'s `normalizeChatResponse()`) so
 * callers who followed the documented example still get a `choices[0]`
 * they can read; `finish_reason` is always `undefined` since the backend
 * never sends one.
 */
export interface Choice {
  index: number;
  message: ChatMessage;
  finish_reason?: string;
}

/**
 * Token usage, in the `prompt_tokens`/`completion_tokens`/`total_tokens`
 * vocabulary docs/ai.md's example response uses. Synthesized client-side
 * from the backend's real `tokens_in`/`tokens_out`/`total_tokens` fields
 * (see `ChatResponse` below) — the wire response never contains a `usage`
 * object under that name.
 */
export interface TokenUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

/**
 * The full result of `ai.chat()`/`ai.chat.create()`/`ai.chat.complete()`.
 * `provider`, `model`, `message`, `tokens_in`, `tokens_out`,
 * `total_tokens`, and `latency_ms` are exactly what `POST /v1/ai/chat`
 * returns on the wire. `choices` and `usage` are derived, client-side
 * convenience views matching docs/ai.md's documented example shape and
 * the mission's requested `Choice`/`Usage` vocabulary — see the `Choice`
 * doc comment above for why they're synthesized rather than passed
 * through.
 */
export interface ChatResponse {
  provider: string;
  model: string;
  message: ChatMessage;
  tokens_in: number;
  tokens_out: number;
  total_tokens: number;
  latency_ms: number;
  choices: Choice[];
  usage: TokenUsage;
}

/** Alias matching the mission's requested `Completion` type name. */
export type Completion = ChatResponse;

/**
 * docs/ai.md "Supported Providers" — one row of the documented provider
 * reference table. This is static, doc-sourced reference data (provider
 * names and their notes), not live per-project state — there is no
 * `X-API-Key` endpoint that returns which providers are actually
 * configured/enabled for a project (that lives behind the Admin
 * Dashboard/JWT API only). See `providers.ts` for the full explanation.
 */
export interface AIProvider {
  name: string;
  value: AIProviderName;
  notes: string;
}

/**
 * docs/ai.md "Supported Providers" — the free-form model notes documented
 * for a provider (e.g. "GPT-4o, GPT-4, GPT-3.5, o1, o3" for `openai`).
 * This is NOT an exhaustive, machine-parseable model catalog — docs/ai.md
 * never enumerates one — so it is kept as the literal documented string
 * rather than split into a fabricated array of exact model IDs. See
 * `models.ts`.
 */
export interface AIModelNotes {
  provider: AIProviderName;
  notes: string;
}

/** Options accepted by `ai.chat.session()` — see chat.ts's `ConversationSession`. */
export interface ConversationOptions {
  /** Optional system prompt seeded as the first message of every session. */
  systemPrompt?: string;
  /** Provider to use for every `send()` call in this session, unless overridden per-call. */
  provider?: AIProviderName | string;
  /** Model to use for every `send()` call in this session, unless overridden per-call. */
  model?: string;
}

/** Per-call overrides accepted by `ConversationSession.send()`. */
export interface ConversationSendOptions {
  provider?: AIProviderName | string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}
