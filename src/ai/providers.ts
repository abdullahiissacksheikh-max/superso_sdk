import { AIProviderError } from './errors.js';
import { IAIProvidersModule } from './interfaces.js';
import { AIProvider } from './types.js';

/**
 * AIProvidersModule — docs/ai.md "Supported Providers". This table is the
 * only place docs/ai.md documents anything about providers; there is no
 * `X-API-Key` endpoint anywhere in the backend
 * (`backend/internal/modules/ai/sdk/routes/sdk_routes.go` registers
 * exactly one route, `POST /chat`) that lists, fetches, or reports which
 * providers are configured/enabled for a project — that data lives
 * exclusively behind the Admin Dashboard JWT API
 * (`/api/v1/projects/:projectId/ai/providers...`), a different auth model
 * than this SDK.
 *
 * `list()`/`get()`/`supports()`/`exists()` are therefore pure, synchronous,
 * client-side lookups over the static table docs/ai.md documents — never a
 * network call. `default()` and `enabled()` are intentionally NOT
 * implemented: which provider is "default" or "enabled" is per-project,
 * server-side state with no SDK-visible representation. To use the
 * gateway's documented default-selection behavior (docs/ai.md "Provider
 * Selection Logic" — first enabled provider is chosen automatically),
 * simply omit `provider` from `ai.chat()`.
 */
const PROVIDERS: readonly AIProvider[] = [
  { name: 'OpenAI', value: 'openai', notes: 'GPT-4o, GPT-4, GPT-3.5, o1, o3' },
  { name: 'Anthropic Claude', value: 'anthropic', notes: 'Claude Sonnet, Opus, Haiku' },
  { name: 'Google Gemini', value: 'gemini', notes: 'Gemini 2.0 Flash, 1.5 Pro, 1.5 Flash' },
  { name: 'xAI Grok', value: 'xai', notes: 'Grok-2, Grok-beta' },
  { name: 'DeepSeek', value: 'deepseek', notes: 'deepseek-chat, deepseek-reasoner' },
  { name: 'OpenRouter', value: 'openrouter', notes: '100+ models via unified endpoint' },
  { name: 'Ollama (Local)', value: 'ollama', notes: 'Self-hosted, no API key required' },
  { name: 'Custom Endpoint', value: 'custom', notes: 'Any OpenAI-compatible endpoint' },
];

export class AIProvidersModule implements IAIProvidersModule {
  /** Every documented provider (name, `provider` value, notes). */
  list(): AIProvider[] {
    return [...PROVIDERS];
  }

  /** Looks up a documented provider by its `provider` value (e.g. `"openai"`). Throws `AIProviderError` if unknown. */
  get(provider: string): AIProvider {
    const found = PROVIDERS.find((p) => p.value === provider);
    if (!found) {
      throw new AIProviderError(`"${provider}" is not a documented Superso AI Gateway provider. Supported values: ${PROVIDERS.map((p) => p.value).join(', ')}.`);
    }
    return found;
  }

  /** `true` if `provider` is one of the documented `provider` values. */
  supports(provider: string): boolean {
    return PROVIDERS.some((p) => p.value === provider);
  }

  /** Alias for `supports()`. */
  exists(provider: string): boolean {
    return this.supports(provider);
  }
}
