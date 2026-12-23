import { SupersoConfig, SupersoConfigOptions } from './src/config/index.js';
import { HttpClient } from './src/client/index.js';
import { AuthModule } from './src/auth/index.js';
import { DatabaseModule } from './src/database/index.js';
import { StorageModule } from './src/storage/index.js';
import { RealtimeModule } from './src/realtime/index.js';
import { MediaModule } from './src/media/index.js';
import { NotificationModule } from './src/notification/index.js';
import { PaymentModule } from './src/payment/index.js';
import { FunctionsModule } from './src/functions/index.js';
import { AIModule } from './src/ai/index.js';

/**
 * Superso — the single entry point for the `supersosdk` package.
 *
 * Construct one instance with your project's baseUrl and apiKey; every
 * service module (auth, database, storage, realtime, media, notifications,
 * payment, ai) shares the same configuration and HTTP client underneath, so
 * headers, base URLs, and token handling are never duplicated.
 *
 * @example
 * ```ts
 * import { Superso } from "supersosdk";
 *
 * const superso = new Superso({
 *   baseUrl: "https://api.superso.live/v1", // or your local/custom SDK URL
 *   apiKey: "superso_dev_xxxxxxxxx",
 * });
 *
 * const { data } = await superso.auth.login({ email, password });
 * superso.setAccessToken(data.access_token);
 * ```
 */
export class Superso {
  private readonly config: SupersoConfig;
  private readonly client: HttpClient;

  readonly auth: AuthModule;
  readonly database: DatabaseModule;
  readonly storage: StorageModule;
  readonly realtime: RealtimeModule;
  readonly media: MediaModule;
  readonly notification: NotificationModule;
  readonly payment: PaymentModule;
  readonly ai: AIModule;
  readonly functions: FunctionsModule;

  constructor(options: SupersoConfigOptions) {
    this.config = new SupersoConfig(options);
    this.client = new HttpClient(this.config);

    this.auth = new AuthModule(this.client);
    this.database = new DatabaseModule(this.client);
    this.storage = new StorageModule(this.client);
    this.realtime = new RealtimeModule(this.client);
    this.media = new MediaModule(this.client);
    this.notification = new NotificationModule(this.client);
    this.payment = new PaymentModule(this.client);
    this.ai = new AIModule(this.client);
    this.functions = new FunctionsModule(this.client);
  }

  /** Updates the project/application API key used on every request. */
  setApiKey(apiKey: string): void {
    this.config.setApiKey(apiKey);
  }

  /** Stores the access token (JWT) to be sent as `Authorization: Bearer <token>` on every request. */
  setAccessToken(accessToken: string): void {
    this.config.setAccessToken(accessToken);
  }

  /** Clears the stored access token, e.g. on logout. */
  clearAccessToken(): void {
    this.config.clearAccessToken();
  }

  /** Returns the currently stored access token, if any. */
  getAccessToken(): string | undefined {
    return this.config.getAccessToken();
  }

  /** Stores the refresh token used to obtain new access tokens. */
  setRefreshToken(refreshToken: string): void {
    this.config.setRefreshToken(refreshToken);
  }

  /** Clears the stored refresh token, e.g. on logout. */
  clearRefreshToken(): void {
    this.config.clearRefreshToken();
  }

  /** Returns the currently stored refresh token, if any. */
  getRefreshToken(): string | undefined {
    return this.config.getRefreshToken();
  }
}

// Re-export shared types, errors, and config so consumers can import
// everything they need from the package root.
export * from './src/types/index.js';
export * from './src/errors/index.js';
export * from './src/config/index.js';
export * from './src/interfaces/index.js';
export * from './src/auth/index.js';
export * from './src/database/index.js';
export * from './src/storage/index.js';
export * from './src/realtime/index.js';
export * from './src/media/index.js';
export * from './src/notification/index.js';
export * from './src/payment/index.js';
export * from './src/ai/index.js';

export * from './src/functions/index.js';
