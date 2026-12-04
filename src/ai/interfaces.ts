import { ChatRequest, CompleteOptions } from './requests.js';
import { AIModelNotes, AIProvider, ChatMessage, ChatResponse, ConversationOptions, ConversationSendOptions } from './types.js';

/** docs/ai.md "Chat Completions" — `POST /v1/ai/chat`, the SDK's one real endpoint. */
export interface IChatModule {
  (request: ChatRequest): Promise<ChatResponse>;
  create(request: ChatRequest): Promise<ChatResponse>;
  complete(messages: ChatMessage[] | string, options?: CompleteOptions): Promise<ChatResponse>;
  session(options?: ConversationOptions): IConversationSession;
}

/** docs/ai.md "Multi-turn Conversation" — client-side message-history bookkeeping over `IChatModule`. No network call is made except through `send()`. */
export interface IConversationSession {
  send(content: string, options?: ConversationSendOptions): Promise<string>;
  history(): ChatMessage[];
  clear(): void;
  reset(): void;
}

/**
 * docs/ai.md "Supported Providers" — static, doc-sourced reference data.
 * No `X-API-Key` endpoint returns which providers are actually
 * configured/enabled for a project (Admin-JWT-dashboard-only); see
 * providers.ts's header comment for the full explanation.
 */
export interface IAIProvidersModule {
  list(): AIProvider[];
  get(provider: string): AIProvider;
  supports(provider: string): boolean;
  exists(provider: string): boolean;
}

/** docs/ai.md "Supported Providers" — the documented (non-exhaustive) model notes per provider. See models.ts's header comment. */
export interface IModelsModule {
  list(): AIModelNotes[];
  byProvider(provider: string): AIModelNotes;
}
