/**
 * String-literal unions documented in docs/ai.md. Centralized here so no
 * other file in this module re-declares (and risks drifting from) the same
 * literal set.
 */

/** docs/ai.md "Chat Completions" — `messages[].role`. Enforced server-side (`ErrInvalidRole` — 400 if violated). */
export type MessageRole = 'system' | 'user' | 'assistant';

/**
 * docs/ai.md "Supported Providers" — the `provider` request field's
 * documented values. Providers are configured/enabled per-project through
 * the Admin Dashboard only; this SDK never hardcodes provider-specific
 * request/response handling — the Superso AI Gateway does that server-side
 * and always returns the same response shape regardless of provider.
 */
export type AIProviderName = 'openai' | 'anthropic' | 'gemini' | 'xai' | 'deepseek' | 'openrouter' | 'ollama' | 'custom';
