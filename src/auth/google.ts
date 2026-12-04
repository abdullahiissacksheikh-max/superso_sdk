import { HttpClient } from '../client/index.js';
import { withSessionCapture } from './capture.js';
import { ApiResponse } from '../types/index.js';
import { IOAuthModule } from './interfaces.js';
import { LoginResponse, OAuthCompleteRequest, OAuthStartRequest, OAuthStartResponse } from './types.js';

/**
 * GoogleModule implements Google OAuth, exposed at `superso.auth.google`.
 *
 * Flow: `start()` with a PKCE challenge, open `authorization_url`, receive
 * `redirect_uri?code=...&provider=google` (or `?error=<code>`), then
 * `complete()` with the code and the verifier.
 */
export class GoogleModule implements IOAuthModule {
  constructor(private readonly client: HttpClient) {}

  /** `POST /auth/google/start`. Never retried automatically. */
  start(body: OAuthStartRequest): Promise<ApiResponse<OAuthStartResponse>> {
    return this.client.post<OAuthStartResponse>('/auth/google/start', body);
  }

  /**
   * `POST /auth/google/complete`. Stores the returned tokens like password
   * login. The code is single-use; never retried automatically.
   */
  complete(body: OAuthCompleteRequest): Promise<ApiResponse<LoginResponse>> {
    return withSessionCapture(this.client, this.client.post<LoginResponse>('/auth/google/complete', body));
  }

  /**
   * @deprecated Cannot work: a browser navigation cannot send the required
   * `x-api-key` header. Use {@link start} and {@link complete}.
   */
  signIn(): string {
    return this.client.resolveUrl('/auth/google');
  }
}
