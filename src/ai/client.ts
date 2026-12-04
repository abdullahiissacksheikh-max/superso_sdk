import { ChatRequestBody } from './requests.js';
import { ChatResponseBody } from './responses.js';
import { ChatResponse } from './types.js';

/**
 * Converts the public, camelCase-ish `ChatRequest`/`CompleteOptions` shape
 * into the exact wire `ChatRequestBody` the backend expects
 * (`backend/internal/modules/ai/dto/dto.go`'s `ChatRequest`) — the ONE
 * place request fields are translated to snake_case, so chat.ts never
 * builds a request body itself.
 */
export function buildChatRequestBody(params: {
  messages: ChatRequestBody['messages'];
  provider?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
  userId?: string;
}): ChatRequestBody {
  return {
    messages: params.messages,
    provider: params.provider,
    model: params.model,
    temperature: params.temperature,
    max_tokens: params.maxTokens,
    stream: params.stream,
    user_id: params.userId,
  };
}

/**
 * Converts the raw `ChatResponseBody` the backend actually returns into
 * the public `ChatResponse` type, synthesizing the `choices`/`usage`
 * convenience views documented in types.ts's header comments. This is the
 * ONE place that synthesis happens — chat.ts and `ConversationSession`
 * both call this rather than re-deriving `choices`/`usage` themselves.
 */
export function normalizeChatResponse(body: ChatResponseBody): ChatResponse {
  return {
    provider: body.provider,
    model: body.model,
    message: body.message,
    tokens_in: body.tokens_in,
    tokens_out: body.tokens_out,
    total_tokens: body.total_tokens,
    latency_ms: body.latency_ms,
    choices: [{ index: 0, message: body.message, finish_reason: undefined }],
    usage: {
      prompt_tokens: body.tokens_in,
      completion_tokens: body.tokens_out,
      total_tokens: body.total_tokens,
    },
  };
}
