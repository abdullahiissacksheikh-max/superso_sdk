import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { toNotificationQuery } from './client.js';
import { withNotificationErrors, DeliveryError } from './errors.js';
import { IQueueModule } from './interfaces.js';
import { QueueListParams } from './requests.js';
import { NotificationActionResult } from './responses.js';
import { NotificationPage, QueueItem } from './types.js';

/**
 * QueueModule implements every `/v1/notifications/queue` monitoring endpoint
 * documented in docs/notification.md ("Queue — REST API Reference"). The
 * queue REST API is for monitoring and management only — notifications
 * enter the queue automatically via `send()`/`broadcast()`/`trigger()`/
 * schedules, never directly. Exposed at `superso.notification.queue`.
 *
 * 0.6.0: `get()`, `statistics()`, `worker()` and `history()` were removed —
 * they are dashboard-only (owner API) and never had an SDK route.
 */
export class QueueModule implements IQueueModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /queue` — docs/notification.md "1. List Queue Items". */
  list(params?: QueueListParams): Promise<ApiResponse<NotificationPage<QueueItem>>> {
    return withNotificationErrors(
      () => this.client.get<NotificationPage<QueueItem>>('/notifications/queue', { query: toNotificationQuery(params) }),
      DeliveryError
    );
  }

  /** `DELETE /queue/:id` — docs/notification.md "6. Cancel Queue Item". Only `pending`/`processing` items can be cancelled. */
  cancel(id: string): Promise<ApiResponse<NotificationActionResult>> {
    return withNotificationErrors(
      () => this.client.delete<NotificationActionResult>(`/notifications/queue/${encodeSegment(id)}`),
      DeliveryError
    );
  }
}
