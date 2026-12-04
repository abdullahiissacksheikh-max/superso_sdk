import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { toNotificationQuery } from './client.js';
import { withNotificationErrors, DeliveryError } from './errors.js';
import { ILogsModule } from './interfaces.js';
import { QueueListParams } from './requests.js';
import { NotificationLog, NotificationPage } from './types.js';

/**
 * LogsModule backs `superso.notification.logs()`.
 *
 * docs/notification.md references `GET /v1/notifications/logs` three times
 * (Send, Broadcast, and the Dashboard "Logs" tab) as the place to check
 * final delivery results, but never gives it a dedicated field-by-field REST
 * spec, and the "Analytics" section states explicitly: "No additional
 * analytics endpoints exist." The only endpoint that is fully documented
 * with the exact purpose described for "logs" — a permanent, filterable
 * delivery audit log ("Full delivery audit log, one row per delivery
 * attempt. Supports filtering by channel, status, and date range.") — is
 * `GET /v1/notifications/queue/history`, whose response shape docs/notification.md
 * states is "identical" to a queue item. `logs()` is implemented as a call
 * to that endpoint rather than a fabricated `/logs` route.
 */
export class LogsModule implements ILogsModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /queue/history` — docs/notification.md "5. Get Queue History" (used here as the Logs data source). */
  list(params?: QueueListParams): Promise<ApiResponse<NotificationPage<NotificationLog>>> {
    return withNotificationErrors(
      () =>
        this.client.get<NotificationPage<NotificationLog>>('/notifications/queue/history', {
          query: toNotificationQuery(params),
        }),
      DeliveryError
    );
  }
}
