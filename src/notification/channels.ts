import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { ValidationError } from '../errors/index.js';
import { withNotificationErrors, ProviderError } from './errors.js';
import { INotificationChannelsModule } from './interfaces.js';
import { ChannelDetail, NotificationChannel } from './types.js';

/**
 * NotificationChannelsModule (named so it does not collide with the Realtime
 * `ChannelsModule` re-exported from the SDK root) implements the read-only `/v1/notifications/channels`
 * endpoints: the project's delivery channels and whether each is enabled
 * in project settings. Exposed at `superso.notification.channels`.
 * Added in 0.7.0.
 */
export class NotificationChannelsModule implements INotificationChannelsModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /channels` — every delivery channel with its enabled state. */
  list(): Promise<ApiResponse<ChannelDetail[]>> {
    return withNotificationErrors(
      () => this.client.get<ChannelDetail[]>('/notifications/channels'),
      ProviderError
    );
  }

  /** `GET /channels/:channel` — one delivery channel (`inapp`, `push`, `email`, `sms`). */
  get(channel: NotificationChannel): Promise<ApiResponse<ChannelDetail>> {
    if (!channel) {
      throw new ValidationError('"channel" is required.');
    }
    return withNotificationErrors(
      () => this.client.get<ChannelDetail>(`/notifications/channels/${encodeSegment(channel)}`),
      ProviderError
    );
  }
}
