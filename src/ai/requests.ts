import { ChatMessage } from './types.js';

/**
 * Wire request DTO for `POST /v1/ai/chat`, matching
 * `backend/internal/modules/ai/dto/dto.go`'s `ChatRequest` field-for-field
 * (confirmed by reading the Go source directly). `temperature`/`max_tokens`
 * are documented nowhere in docs/ai.md's request field table but exist as
 * real, optional override fields on the backend DTO — included here since
 * they're part of the real, working request contract.
 */
export interface ChatRequestBody {
  /** Ordered list of messages. Must have at least one (`ErrMissingMessages` — 400 if empty). */
  messages: ChatMessage[];
  /** Optional. Falls back to the project's first enabled provider when omitted. */
  provider?: string;
  /** Optional. Falls back to the provider's configured default model when omitted. */
  model?: string;
  /** Optional per-request override of the provider's configured temperature. */
  temperature?: number;
  /** Optional per-request override of the provider's configured max tokens. */
  max_tokens?: number;
  /** Reserved by the backend for future streaming support; currently non-streaming only regardless of value. */
  stream?: boolean;
  /** Optional caller-supplied identifier attached to the usage log for this request. */
  user_id?: string;
}

/** Public-facing options for `ai.chat()`/`ai.chat.create()` — same fields as `ChatRequestBody`, camelCase where the wire DTO uses snake_case, translated in chat.ts. */
export interface ChatRequest {
  messages: ChatMessage[];
  provider?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
  userId?: string;
}

/** Options for `ai.chat.complete()` — a convenience overload that accepts a flat list of messages (or a single string as a single user message) instead of a full `ChatRequest`. */
export interface CompleteOptions {
  provider?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  userId?: string;
}
