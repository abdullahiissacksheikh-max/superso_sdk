import { HttpClient } from '../client/index.js';

/**
 * Every service module (auth, database, storage, realtime, media,
 * notifications, payment, ai) implements this interface. A module only ever
 * receives the shared HttpClient — never its own config, headers, or URL
 * builder — so there is exactly one code path for HTTP, auth headers, and
 * error handling across the whole SDK.
 */
export interface SdkModule {
  readonly client: HttpClient;
}
