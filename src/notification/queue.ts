import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { UnsupportedOperationError } from '../errors/SupersoError.js';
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
  /**
   * @deprecated Dashboard-only (owner API `GET /api/v1/projects/:projectId/notifications/queue/:id`);
   * there is no SDK route. Throws `UnsupportedOperationError` without a request. Removed in 0.6.0.
   */
  get(id: string): Promise<ApiResponse<QueueItem>> {
    return Promise.reject(new UnsupportedOperationError('notification.queue.get() is dashboard-only; it has no SDK API and is deprecated.'));
  }


  /** `GET /queue/statistics` — docs/notification.md "3. Get Queue Statistics". */
  /**
   * @deprecated Dashboard-only (owner API `GET /api/v1/projects/:projectId/notifications/queue/statistics`);
   * there is no SDK route. Throws `UnsupportedOperationError` without a request. Removed in 0.6.0.
   */
  statistics(): Promise<ApiResponse<QueueStatistics>> {
    return Promise.reject(new UnsupportedOperationError('notification.queue.statistics() is dashboard-only; it has no SDK API and is deprecated.'));
  }


  /** `GET /queue/worker` — docs/notification.md "4. Get Worker Status". */
  /**
   * @deprecated Dashboard-only (owner API `GET /api/v1/projects/:projectId/notifications/queue/worker`);
   * there is no SDK route. Throws `UnsupportedOperationError` without a request. Removed in 0.6.0.
   */
  worker(): Promise<ApiResponse<QueueWorkerStatus>> {
    return Promise.reject(new UnsupportedOperationError('notification.queue.worker() is dashboard-only; it has no SDK API and is deprecated.'));
  }


  /** `GET /queue/history` — docs/notification.md "5. Get Queue History". Same params/shape as `list()`, terminal statuses only. */
  /**
   * @deprecated Dashboard-only (owner API `GET /api/v1/projects/:projectId/notifications/queue/history`);
   * there is no SDK route. Throws `UnsupportedOperationError` without a request. Removed in 0.6.0.
   */
  history(params?: QueueListParams): Promise<ApiResponse<NotificationPage<QueueItem>>> {
    return Promise.reject(new UnsupportedOperationError('notification.queue.history() is dashboard-only; it has no SDK API and is deprecated.'));
  }


  /** `DELETE /queue/:id` — docs/notification.md "6. Cancel Queue Item". Only `pending`/`processing` items can be cancelled. */
  cancel(id: string): Promise<ApiResponse<NotificationActionResult>> {
    return withNotificationErrors(
      () => this.client.delete<NotificationActionResult>(`/notifications/queue/${encodeSegment(id)}`),
      DeliveryError
    );
  }
}
