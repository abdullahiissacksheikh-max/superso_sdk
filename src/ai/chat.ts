import { HttpClient } from '../client/index.js';
import { buildChatRequestBody, normalizeChatResponse } from './client.js';
import { withAIErrors } from './errors.js';
import { IChatModule, IConversationSession } from './interfaces.js';
import { ChatRequest } from './requests.js';
import { ChatResponseBody } from './responses.js';
import { ChatMessage, ChatResponse, ConversationOptions, ConversationSendOptions } from './types.js';
import { validateChatMessages } from './validators.js';

/** A plain async function that sends one chat request and returns the normalized response — shared by `ChatModule` and every `ConversationSession`. */
type ChatSender = (request: ChatRequest) => Promise<ChatResponse>;

/**
 * Builds the `ai.chat` surface: `POST /v1/ai/chat` — docs/ai.md's "Chat
 * Completions" — is the only real endpoint in this entire module. `ai.chat`
 * is directly callable (`await ai.chat({ messages })`) AND exposes
 * `.create()` (identical), `.complete()` (a convenience overload accepting
 * a bare string or a flat message array instead of a full request), and
 * `.session()` (docs/ai.md's "Multi-turn Conversation" pattern, made
 * stateful) — matching every one of the mission's literal usage examples.
 *
 * `create()`/`complete()` are two names for the exact same call — the
 * backend has no separate "completions" endpoint, so neither duplicates
 * the request logic; both funnel through the same `sendChat()`.
 */
export function createChatModule(client: HttpClient): IChatModule {
  const sendChat: ChatSender = async (request) => {
    validateChatMessages(request.messages);
    return withAIErrors(async () => {
      const body = buildChatRequestBody({
        messages: request.messages,
        provider: request.provider,
        model: request.model,
        temperature: request.temperature,
        maxTokens: request.maxTokens,
        stream: request.stream,
        userId: request.userId,
      });
      const { data } = await client.post<ChatResponseBody>('/ai/chat', body);
      return normalizeChatResponse(data);
    });
  };

  const chat = ((request: ChatRequest) => sendChat(request)) as IChatModule;

  chat.create = (request) => sendChat(request);

  chat.complete = (messages, options) => {
    const messageList: ChatMessage[] = typeof messages === 'string' ? [{ role: 'user', content: messages }] : messages;
    return sendChat({
      messages: messageList,
      provider: options?.provider,
      model: options?.model,
      temperature: options?.temperature,
      maxTokens: options?.maxTokens,
      userId: options?.userId,
    });
  };

  chat.session = (options) => new ConversationSession(sendChat, options);

  return chat;
}

/**
 * ConversationSession — docs/ai.md "Multi-turn Conversation": the doc's own
 * example maintains a plain `history` array and prepends it to every
 * request. This class is exactly that pattern, encapsulated: `send()`
 * appends the user message, calls `ai.chat()` with the full history (plus
 * an optional seeded system prompt), appends the assistant's reply, and
 * returns the reply text. No network call is made by `history()`,
 * `clear()`, or `reset()` — they only manage the local message array.
 */
class ConversationSession implements IConversationSession {
  private readonly systemPrompt?: string;
  private readonly defaultProvider?: string;
  private readonly defaultModel?: string;
  private messages: ChatMessage[];

  constructor(
    private readonly sendChat: ChatSender,
    options?: ConversationOptions
  ) {
    this.systemPrompt = options?.systemPrompt;
    this.defaultProvider = options?.provider;
    this.defaultModel = options?.model;
    this.messages = this.seedMessages();
  }

  /** Appends `content` as a `user` message, sends the full conversation history, appends the `assistant` reply, and returns the reply text. */
  async send(content: string, options?: ConversationSendOptions): Promise<string> {
    this.messages.push({ role: 'user', content });

    const response = await this.sendChat({
      messages: [...this.messages],
      provider: options?.provider ?? this.defaultProvider,
      model: options?.model ?? this.defaultModel,
      temperature: options?.temperature,
      maxTokens: options?.maxTokens,
    });

    this.messages.push(response.message);
    return response.message.content;
  }

  /** The full message history maintained so far (including the seeded system prompt, if any). Returns a copy — mutating the result does not affect the session. */
  history(): ChatMessage[] {
    return [...this.messages];
  }

  /** Empties the entire history, including the seeded system prompt. */
  clear(): void {
    this.messages = [];
  }

  /** Restores the history to its initial state (the seeded system prompt, if any, and nothing else). */
  reset(): void {
    this.messages = this.seedMessages();
  }

  private seedMessages(): ChatMessage[] {
    return this.systemPrompt ? [{ role: 'system', content: this.systemPrompt }] : [];
  }
}
