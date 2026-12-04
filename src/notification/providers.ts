import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { withNotificationErrors, ProviderError } from './errors.js';
import { IProvidersModule } from './interfaces.js';
import { ProviderConfigMap, ProviderStatusMap } from './types.js';

/**
 * ProvidersModule implements every `/v1/notifications/providers` endpoint
 * documented in docs/notification.md ("Providers" and "Notification
 * Preferences (Enterprise)" — "Get Provider Status"). Exposed at
 * `superso.notification.providers`.
 */
export class ProvidersModule implements IProvidersModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /providers` — docs/notification.md "Get Available Providers". Returns the active provider per channel. */
  list(): Promise<ApiResponse<ProviderConfigMap>> {
    return withNotificationErrors(
      () => this.client.get<ProviderConfigMap>('/notifications/providers'),
      ProviderError
    );
  }

  /** `GET /providers/status` — docs/notification.md "Get Provider Status". Returns only `configured` — credentials are never exposed. */
  status(): Promise<ApiResponse<ProviderStatusMap>> {
    return withNotificationErrors(
      () => this.client.get<ProviderStatusMap>('/notifications/providers/status'),
      ProviderError
    );
  }
}
