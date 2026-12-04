import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { DeliveryError, withNotificationErrors } from './errors.js';
import { INotificationBroadcastModule } from './interfaces.js';
import { BroadcastRequest } from './requests.js';
import { BroadcastResult } from './responses.js';
import { validateBroadcastRequest } from './validators.js';

/**
 * NotificationBroadcastModule implements `POST /v1/notifications/broadcast`
 * (docs/notification.md "Broadcast") — queues one notification per resolved
 * recipient. Supports every documented `target_mode` (`device_users`
 * default, `auth_users`, `selected_users`) and field (channel, recipient_ids,
 * template_id, subject, body, variables, metadata). Exposed at
 * `superso.notification.broadcast()`.
 *
 * Named `NotificationBroadcastModule` (not the bare `BroadcastModule`)
 * because the Realtime module already exports a `BroadcastModule` — see
 * realtime/broadcast.ts — and both are re-exported from the SDK root via
 * `export *`, so a bare name would collide.
 */
export class NotificationBroadcastModule implements INotificationBroadcastModule {
  constructor(private readonly client: HttpClient) {}

  broadcast(request: BroadcastRequest): Promise<ApiResponse<BroadcastResult>> {
    validateBroadcastRequest(request);
    return withNotificationErrors(
      () => this.client.post<BroadcastResult>('/notifications/broadcast', request),
      DeliveryError
    );
  }
}
