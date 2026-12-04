import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { toNotificationQuery } from './client.js';
import { withNotificationErrors, DeliveryError } from './errors.js';
import { IAnalyticsModule } from './interfaces.js';
import { AnalyticsParams } from './requests.js';
import { Analytics } from './types.js';

/**
 * AnalyticsModule implements `GET /v1/notifications/analytics`
 * (docs/notification.md "Analytics") — the single source of truth for all
 * Notification Engine delivery data. "No additional analytics endpoints
 * exist" per the doc, so this is the only method on this module. Exposed at
 * `superso.notification.analytics()`.
 */
export class AnalyticsModule implements IAnalyticsModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /analytics` — `days` (1–365, default 30) and `channel` (default `all`) are both optional and composable. */
  get(params?: AnalyticsParams): Promise<ApiResponse<Analytics>> {
    return withNotificationErrors(
      () => this.client.get<Analytics>('/notifications/analytics', { query: toNotificationQuery(params) }),
      DeliveryError
    );
  }
}
