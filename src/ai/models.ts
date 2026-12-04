import { ModelError } from './errors.js';
import { IModelsModule } from './interfaces.js';
import { AIModelNotes } from './types.js';
import { AIProvidersModule } from './providers.js';

/**
 * ModelsModule — docs/ai.md "Supported Providers". docs/ai.md never
 * documents a machine-readable model catalog: the "Notes" column is
 * free-form prose ("GPT-4o, GPT-4, GPT-3.5, o1, o3" for `openai`;
 * "100+ models via unified endpoint" for `openrouter`; "Self-hosted, no
 * API key required" for `ollama`), and there is no `X-API-Key` endpoint
 * that returns an actual model list (the only comparable data —
 * `GetAvailableModels` — lives behind the Admin Dashboard JWT API at
 * `/api/v1/projects/:projectId/ai/providers/:providerName/models`, a
 * different auth model than this SDK).
 *
 * `list()`/`byProvider()` therefore return the literal documented notes
 * string per provider — not a fabricated array of exact model IDs.
 * `default()`/`supports()` are intentionally NOT implemented: which model
 * a provider defaults to is per-project, Admin-configured server-side
 * state (`default_model`) with no SDK-visible representation, and there is
 * no authoritative catalog to validate a model string against. Simply omit
 * `model` from `ai.chat()`/`ai.chat.create()` to use the provider's
 * configured default, per docs/ai.md's own request-field documentation.
 */
export class ModelsModule implements IModelsModule {
  constructor(private readonly providers: AIProvidersModule) {}

  /** The documented model notes for every provider. */
  list(): AIModelNotes[] {
    return this.providers.list().map((provider) => ({ provider: provider.value, notes: provider.notes }));
  }

  /** The documented model notes for a single provider. Throws `ModelError` if the provider is not documented. */
  byProvider(provider: string): AIModelNotes {
    if (!this.providers.supports(provider)) {
      throw new ModelError(`"${provider}" is not a documented Superso AI Gateway provider, so it has no documented model notes.`);
    }
    const info = this.providers.get(provider);
    return { provider: info.value, notes: info.notes };
  }
}
