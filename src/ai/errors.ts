import { isAuthorizationPolicyError, RateLimitError, SupersoError, SupersoErrorOptions } from '../errors/index.js';

/**
 * AI-domain error hierarchy. `RateLimitError` is reused as-is from the
 * shared hierarchy (`src/errors/SupersoError.ts`) rather than redefined —
 * it already fits exactly. `TimeoutError`/`ProviderError` are prefixed
 * `AITimeoutError`/`AIProviderError` since the bare names are already
 * exported by the Realtime and Notification modules respectively, and
 * would collide at the package root's `export *` barrel.
 */

/** Base class for every error specific to the AI module. */
export class AIError extends SupersoError {
  constructor(options: SupersoErrorOptions) {
    super(options);
    this.name = 'AIError';
  }
}

/** `POST /v1/ai/chat` request failures not covered by a more specific subclass below. */
export class ChatError extends AIError {
  constructor(message: string, status?: number, details?: unknown) {
    super({ message, status, code: 'CHAT_ERROR', details });
    this.name = 'ChatError';
  }
}

/**
 * Provider lookup/availability failures: an unknown `provider` value (checked
 * client-side against docs/ai.md's documented provider table — see
 * providers.ts), or the gateway reporting the provider is not found (404),
 * disabled, unsupported, or has no API key configured (503) — confirmed via
 * `backend/internal/modules/ai/handler/sdk_handler.go`'s `mapSDKErr`.
 */
export class AIProviderError extends AIError {
  constructor(message: string, status?: number, details?: unknown) {
    super({ message, status, code: 'AI_PROVIDER_ERROR', details });
    this.name = 'AIProviderError';
  }
}

/** An unknown/unsupported model or provider value passed to `models.byProvider()`/`providers.get()`. Client-side only — the backend does not validate model names against a catalog. */
export class ModelError extends AIError {
  constructor(message: string, details?: unknown) {
    super({ message, code: 'MODEL_ERROR', details });
    this.name = 'ModelError';
  }
}

/** Daily/weekly/monthly token or request limit exceeded (HTTP 429 — confirmed via `mapSDKErr`'s `ErrDailyTokenLimitExceeded`/`ErrWeeklyTokenLimitExceeded`/`ErrMonthlyTokenLimitExceeded`/`ErrDailyRequestLimitExceeded` mapping). */
export class LimitExceededError extends AIError {
  constructor(message = 'An AI Gateway usage limit has been exceeded.', details?: unknown) {
    super({ message, status: 429, code: 'LIMIT_EXCEEDED', details });
    this.name = 'LimitExceededError';
  }
}

/** The upstream AI provider itself failed, rate-limited, timed out, or rejected authentication (HTTP 502 — confirmed via `mapSDKErr`'s `ErrProviderAPIError`/`ErrProviderRateLimited`/`ErrProviderTimeout`/`ErrProviderAuthFailed` mapping). */
export class GatewayError extends AIError {
  constructor(message: string, details?: unknown) {
    super({ message, status: 502, code: 'GATEWAY_ERROR', details });
    this.name = 'GatewayError';
  }
}

/** The upstream AI provider did not respond in time (a `GatewayError` refinement — see `withAIErrors()`). */
export class AITimeoutError extends GatewayError {
  constructor(message = 'The AI provider request timed out.', details?: unknown) {
    super(message, details);
    this.name = 'AITimeoutError';
  }
}

/**
 * Wraps a call that goes through the shared `HttpClient`, re-throwing the
 * resulting `SupersoError` as the more specific AI subclass based on the
 * real HTTP status `backend/internal/modules/ai/handler/sdk_handler.go`'s
 * `mapSDKErr` returns (there is no machine-readable error `code` field on
 * this backend's error envelope — every error uses the generic `"ERROR"`
 * code — so status + message content is the only reliable signal),
 * passing everything else (401 → shared `AuthenticationError`, 400 →
 * shared `ValidationError`, 500 → shared `ServerError`) through unchanged
 * since those already fit the shared hierarchy exactly.
 */
export async function withAIErrors<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    // 0.6.0: authorization errors (incl. 503 POLICY_UNAVAILABLE) pass through.
    if (isAuthorizationPolicyError(err)) throw err;
    if (err instanceof RateLimitError) {
      // The shared HttpClient already maps HTTP 429 to `RateLimitError`.
      // Every 429 this backend returns is an AI Gateway usage-limit
      // rejection (`ErrDaily/Weekly/MonthlyTokenLimitExceeded`,
      // `ErrDailyRequestLimitExceeded`) — provider-side rate limiting is
      // surfaced as 502 (`ErrProviderRateLimited`), not 429 — so 429 always
      // becomes `LimitExceededError` here.
      throw new LimitExceededError(err.message, err.details);
    }
    if (err instanceof SupersoError) {
      const { message, status, details } = err;
      if (status === 404 || status === 503) {
        throw new AIProviderError(message, status, details);
      }
      if (status === 502) {
        if (/timed out|timeout/i.test(message)) {
          throw new AITimeoutError(message, details);
        }
        throw new GatewayError(message, details);
      }
    }
    throw err;
  }
}
