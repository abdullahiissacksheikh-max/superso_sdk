import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { TriggerError, withNotificationErrors } from './errors.js';
import { ITriggerModule } from './interfaces.js';
import { TriggerRequest } from './requests.js';
import { TriggerResult } from './responses.js';
import { validateTriggerRequest } from './validators.js';

/**
 * TriggerModule implements `POST /v1/notifications/trigger`
 * (docs/notification.md "Trigger Event") — the primary integration point.
 * Application code supplies only `event_key`, `recipient_id`, and `context`;
 * the engine resolves template/channel mappings internally. Supports
 * `dry_run` (renders without delivering) and `channels` (restricts delivery
 * to a subset of the event's configured channels). Exposed at
 * `superso.notification.trigger()`.
 */
export class TriggerModule implements ITriggerModule {
  constructor(private readonly client: HttpClient) {}

  trigger(request: TriggerRequest): Promise<ApiResponse<TriggerResult>> {
    validateTriggerRequest(request);
    return withNotificationErrors(
      () => this.client.post<TriggerResult>('/notifications/trigger', request),
      TriggerError
    );
  }
}
