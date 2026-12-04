import { HttpClient } from '../client/index.js';
import { SdkModule } from '../interfaces/index.js';
import { createChatModule } from './chat.js';
import { IChatModule } from './interfaces.js';
import { ModelsModule } from './models.js';
import { AIProvidersModule } from './providers.js';

/**
 * AIModule — composition root for the Superso AI Gateway SDK (docs/ai.md).
 *
 *   await ai.chat({ messages: [{ role: 'user', content: '...' }] })
 *   await ai.chat.create({ messages, provider: 'anthropic', model: 'claude-sonnet-4-6' })
 *   await ai.chat.complete('Write a haiku about the ocean.')
 *
 *   const conversation = ai.chat.session({ systemPrompt: 'You are a helpful coding assistant.' })
 *   await conversation.send('What does Array.reduce do?')
 *   await conversation.send('Can you show me an example?')
 *   conversation.history()
 *   conversation.clear()
 *   conversation.reset()
 *
 *   ai.providers.list()
 *   ai.providers.get('openai')
 *   ai.providers.supports('anthropic')
 *
 *   ai.models.list()
 *   ai.models.byProvider('gemini')
 *
 * Authentication is always automatic — every call is routed through the
 * shared `HttpClient`, which attaches `x-api-key` from `SupersoConfig`.
 * Application code never touches headers, `Authorization`, `Bearer`, or a
 * raw `/v1/ai/...` URL.
 *
 * SCOPE — docs/ai.md documents exactly ONE REST endpoint anywhere in the
 * file: `POST /v1/ai/chat`. Everything else the mission asked for
 * (`usage`, `analytics`, `logs`, `limits`, `settings`, and any notion of a
 * live/queryable `providers`/`models` catalog) is described in docs/ai.md
 * only as an Admin Dashboard *page* — no endpoint path, method, or schema
 * is ever given. Cross-checking the backend directly confirms this:
 * `backend/internal/modules/ai/sdk/routes/sdk_routes.go` (the complete
 * `X-API-Key` route table) registers exactly one route, `POST /chat`.
 * Every provider/usage/analytics/log/limit lookup lives exclusively behind
 * `backend/internal/modules/ai/routes/admin_routes.go`
 * (`/api/v1/projects/:projectId/ai/...`, Admin-JWT auth) — a different
 * authentication model than this SDK's `X-API-Key`-only design — and there
 * is no "settings" backend route at all, SDK or Admin.
 *
 * Per this project's confirmed decision, this SDK therefore implements:
 *  - `chat` (real, working `POST /v1/ai/chat`, plus a pure client-side
 *    multi-turn `session()` wrapper — no network call beyond `chat()`
 *    itself).
 *  - `providers`/`models` as static, synchronous, doc-sourced reference
 *    lookups (docs/ai.md's "Supported Providers" table) — never a network
 *    call, since no such live endpoint exists.
 *
 * `usage`, `analytics`, `logs`, `limits`, and `settings` are NOT exposed
 * here — each has its own file (usage.ts/analytics.ts/logs.ts/limits.ts/
 * settings.ts) documenting exactly why, rather than shipping a method that
 * would 404 against the real backend.
 */
export class AIModule implements SdkModule {
  readonly chat: IChatModule;
  readonly providers: AIProvidersModule;
  readonly models: ModelsModule;

  constructor(readonly client: HttpClient) {
    this.chat = createChatModule(client);
    this.providers = new AIProvidersModule();
    this.models = new ModelsModule(this.providers);
  }
}
