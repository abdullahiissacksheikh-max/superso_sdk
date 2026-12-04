import { HttpClient } from '../client/index.js';
import { withSessionCapture } from './capture.js';
import { ApiResponse } from '../types/index.js';
import { ValidationError } from '../errors/index.js';
import { ISessionModule } from './interfaces.js';
import { AuthTokens, AuthUser, LoginRequest, LoginResponse, RegisterRequest, RegisterResponse } from './types.js';

/**
 * SessionModule implements §5 Core Authentication from docs/auth.md:
 * register, login, logout, refresh, current user, and delete account.
 * Every request is issued through the shared HttpClient — no local
 * headers, URL building, or Authorization logic.
 */
export class SessionModule implements ISessionModule {
  constructor(private readonly client: HttpClient) {}

  /** `POST /auth/register` */
  register(body: RegisterRequest): Promise<ApiResponse<RegisterResponse>> {
    return withSessionCapture(this.client, this.client.post<RegisterResponse>('/auth/register', body));
  }

  /** `POST /auth/login` */
  login(body: LoginRequest): Promise<ApiResponse<LoginResponse>> {
    return withSessionCapture(this.client, this.client.post<LoginResponse>('/auth/login', body));
  }

  /**
   * `POST /auth/logout` — revokes the given refresh token session. Falls
   * back to the token stored via `tokens.setRefreshToken()` when none is
   * passed explicitly.
   */
  logout(refreshToken?: string): Promise<ApiResponse<null>> {
    const token = refreshToken ?? this.client.getRefreshToken();
    if (!token) {
      throw new ValidationError(
        'logout() requires a refresh token — pass one explicitly or call auth.tokens.setRefreshToken() first.'
      );
    }
    // Clear the stored session once the server has accepted the logout — the
    // mirror image of the automatic capture on login (see capture.ts). Without
    // this, a logged-out client kept sending a stale `Authorization` header and
    // kept attaching the dead token to Media WebSocket connections, so a
    // signed-out user could still be recorded under their old identity.
    // Tokens are cleared only on success; a failed logout leaves the session
    // intact so the caller can retry.
    return this.client.post<null>('/auth/logout', { refresh_token: token }).then((response) => {
      this.client.clearAccessToken();
      this.client.clearRefreshToken();
      return response;
    });
  }

  /**
   * `POST /auth/refresh` — issues a new access token and rotates the
   * refresh token. Falls back to the token stored via
   * `tokens.setRefreshToken()` when none is passed explicitly.
   */
  refresh(refreshToken?: string): Promise<ApiResponse<AuthTokens>> {
    const token = refreshToken ?? this.client.getRefreshToken();
    if (!token) {
      throw new ValidationError(
        'refresh() requires a refresh token — pass one explicitly or call auth.tokens.setRefreshToken() first.'
      );
    }
    return withSessionCapture(this.client, this.client.post<AuthTokens>('/auth/refresh', { refresh_token: token }));
  }

  /** `GET /auth/me` — requires an active access token. */
  me(): Promise<ApiResponse<AuthUser>> {
    return this.client.get<AuthUser>('/auth/me');
  }

  /** `DELETE /auth/account` — irreversible, requires an active access token. */
  deleteAccount(): Promise<ApiResponse<null>> {
    return this.client.delete<null>('/auth/account');
  }
}
