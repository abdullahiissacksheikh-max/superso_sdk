import { ChatMessage } from './types.js';

/**
 * Raw wire response body for `POST /v1/ai/chat`, matching
 * `backend/internal/modules/ai/dto/dto.go`'s `ChatResponse` field-for-field
 * (confirmed by reading the Go source and `handler/sdk_handler.go`'s
 * `response.Success(c, 200, "Chat response", resp)` call directly — this
 * is the literal JSON the server sends, NOT the `{id, choices, usage}`
 * shape shown in docs/ai.md's example, which does not match the running
 * backend). `client.ts`'s `normalizeChatResponse()` is the only place this
 * raw shape is converted into the public `ChatResponse` type (types.ts).
 */
export interface ChatResponseBody {
  provider: string;
  model: string;
  message: ChatMessage;
  tokens_in: number;
  tokens_out: number;
  total_tokens: number;
  latency_ms: number;
}
