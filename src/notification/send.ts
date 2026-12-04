import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { DeliveryError, withNotificationErrors } from './errors.js';
import { ISendModule } from './interfaces.js';
import { NotificationSendRequest } from './requests.js';
import { NotificationSendResult } from './responses.js';
import { validateSendRequest } from './validators.js';

/**
 * SendModule implements `POST /v1/notifications/send` (docs/notification.md
 * "Send") — the single-recipient delivery endpoint. Supports every
 * documented field: channel, recipient_id, recipient_ref, template_id,
 * subject, body, variables, context, action_url, image_url, icon, category,
 * scheduled_for, metadata. Exposed at `superso.notification.send()`.
 */
export class SendModule implements ISendModule {
  constructor(private readonly client: HttpClient) {}

  send(request: NotificationSendRequest): Promise<ApiResponse<NotificationSendResult>> {
    validateSendRequest(request);
    return withNotificationErrors(
      () => this.client.post<NotificationSendResult>('/notifications/send', request),
      DeliveryError
    );
  }
}
