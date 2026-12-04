import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { toNotificationQuery } from './client.js';
import { withNotificationErrors, DeliveryError } from './errors.js';
import { IQueueModule } from './interfaces.js';
import { QueueListParams } from './requests.js';
import { NotificationActionResult } from './responses.js';
import { NotificationPage, QueueItem, QueueStatistics, QueueWorkerStatus } from './types.js';

/**
 * QueueModule implements every `/v1/notifications/queue` monitoring endpoint
 * documented in docs/notification.md ("Queue — REST API Reference"). The
 * queue REST API is for monitoring and management only — notifications
 * enter the queue automatically via `send()`/`broadcast()`/`trigger()`/
 * schedules, never directly. Exposed at `superso.notification.queue`.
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

  /** `GET /queue/:id` — docs/notification.md "2. Get Queue Item". */
  get(id: string): Promise<ApiResponse<QueueItem>> {
    return withNotificationErrors(
      () => this.client.get<QueueItem>(`/notifications/queue/${encodeURIComponent(id)}`),
      DeliveryError
    );
  }

  /** `GET /queue/statistics` — docs/notification.md "3. Get Queue Statistics". */
  statistics(): Promise<ApiResponse<QueueStatistics>> {
    return withNotificationErrors(
      () => this.client.get<QueueStatistics>('/notifications/queue/statistics'),
      DeliveryError
    );
  }

  /** `GET /queue/worker` — docs/notification.md "4. Get Worker Status". */
  worker(): Promise<ApiResponse<QueueWorkerStatus>> {
    return withNotificationErrors(
      () => this.client.get<QueueWorkerStatus>('/notifications/queue/worker'),
      DeliveryError
    );
  }

  /** `GET /queue/history` — docs/notification.md "5. Get Queue History". Same params/shape as `list()`, terminal statuses only. */
  history(params?: QueueListParams): Promise<ApiResponse<NotificationPage<QueueItem>>> {
    return withNotificationErrors(
      () => this.client.get<NotificationPage<QueueItem>>('/notifications/queue/history', { query: toNotificationQuery(params) }),
      DeliveryError
    );
  }

  /** `DELETE /queue/:id` — docs/notification.md "6. Cancel Queue Item". Only `pending`/`processing` items can be cancelled. */
  cancel(id: string): Promise<ApiResponse<NotificationActionResult>> {
    return withNotificationErrors(
      () => this.client.delete<NotificationActionResult>(`/notifications/queue/${encodeURIComponent(id)}`),
      DeliveryError
    );
  }
}
