import { HttpClient } from '../client/index.js';
import { ITokensModule } from './interfaces.js';

/**
 * TokensModule exposes token accessors at `superso.auth.tokens`. It holds no
 * state of its own — every call delegates straight to the shared
 * HttpClient (which in turn delegates to SupersoConfig), so there is
 * exactly one place access/refresh tokens are ever stored, and the
 * HttpClient automatically attaches `Authorization: Bearer <token>` the
 * moment `setAccessToken()` has been called.
 */
export class TokensModule implements ITokensModule {
  constructor(private readonly client: HttpClient) {}

  setAccessToken(token: string): void {
    this.client.setAccessToken(token);
  }

  getAccessToken(): string | undefined {
    return this.client.getAccessToken();
  }

  clearAccessToken(): void {
    this.client.clearAccessToken();
  }

  setRefreshToken(token: string): void {
    this.client.setRefreshToken(token);
  }

  getRefreshToken(): string | undefined {
    return this.client.getRefreshToken();
  }

  clearRefreshToken(): void {
    this.client.clearRefreshToken();
  }
}
