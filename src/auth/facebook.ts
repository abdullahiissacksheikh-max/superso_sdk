import { HttpClient } from '../client/index.js';
import { withSessionCapture } from './capture.js';
import { ApiResponse } from '../types/index.js';
import { IOAuthModule } from './interfaces.js';
import { LoginResponse, OAuthCompleteRequest, OAuthStartRequest, OAuthStartResponse } from './types.js';

/**
 * FacebookModule implements Facebook OAuth, exposed at `superso.auth.facebook`.
 *
 * Flow: `start()` with a PKCE challenge, open `authorization_url`, receive
 * `redirect_uri?code=...&provider=facebook` (or `?error=<code>`), then
 * `complete()` with the code and the verifier.
 */
export class FacebookModule implements IOAuthModule {
  constructor(private readonly client: HttpClient) {}

  /** `POST /auth/facebook/start`. Never retried automatically. */
  start(body: OAuthStartRequest): Promise<ApiResponse<OAuthStartResponse>> {
    return this.client.post<OAuthStartResponse>('/auth/facebook/start', body);
  }

  /**
   * `POST /auth/facebook/complete`. Stores the returned tokens like password
   * login. The code is single-use; never retried automatically.
   */
  complete(body: OAuthCompleteRequest): Promise<ApiResponse<LoginResponse>> {
    return withSessionCapture(this.client, this.client.post<LoginResponse>('/auth/facebook/complete', body));
  }

  /**
   * @deprecated Cannot work: a browser navigation cannot send the required
   * `x-api-key` header. Use {@link start} and {@link complete}.
   */
  signIn(): string {
    return this.client.resolveUrl('/auth/facebook');
  }
}
