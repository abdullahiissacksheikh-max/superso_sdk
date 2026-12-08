import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { ValidationError } from '../errors/index.js';
import { toNotificationQuery, withOptionalUserId } from './client.js';
import { withNotificationErrors, ProviderError } from './errors.js';
import { IDevicesModule } from './interfaces.js';
import { DeviceListParams, DeviceRegisterRequest, DeviceUpdateRequest } from './requests.js';
import { NotificationActionResult } from './responses.js';
import { Device, NotificationPage } from './types.js';

/**
 * DevicesModule implements every `/v1/notifications/devices` endpoint
 * documented in docs/notification.md ("Devices"). Exposed at
 * `superso.notification.devices`.
 *
 * Devices are user-scoped like the inbox (backend, SDK 0.7.0): with a
 * signed-in user the user id comes from the access token, so `user_id` is
 * optional and sent only when given (a different id → 403 `FORBIDDEN_USER`;
 * another user's device → 404). Without a token only a trusted server key
 * may name a user or list every device.
 */
export class DevicesModule implements IDevicesModule {
  constructor(private readonly client: HttpClient) {}

  /** `POST /devices` — docs/notification.md "Register Device". Upserts by token — registering an existing token updates it. `user_id` is optional (sent only when given). */
  register(request: DeviceRegisterRequest): Promise<ApiResponse<Device>> {
    if (!request.device_token) {
      throw new ValidationError('"device_token" is required.');
    }
    if (!request.platform) {
      throw new ValidationError('"platform" is required.');
    }
    return withNotificationErrors(
      () => this.client.post<Device>('/notifications/devices', withOptionalUserId(request)),
      ProviderError
    );
  }

  /** `GET /devices` — docs/notification.md "List Devices". With a signed-in user: that user's devices. `user_id` (another user) or a project-wide list needs a trusted server key. */
  list(params?: DeviceListParams): Promise<ApiResponse<NotificationPage<Device>>> {
    return withNotificationErrors(
      () => this.client.get<NotificationPage<Device>>('/notifications/devices', { query: toNotificationQuery(params) }),
      ProviderError
    );
  }

  /** `PATCH /devices/:deviceId` — docs/notification.md "Update Device". All fields optional. */
  update(deviceId: string, request: DeviceUpdateRequest): Promise<ApiResponse<Device>> {
    if (!deviceId) {
      throw new ValidationError('"deviceId" is required.');
    }
    return withNotificationErrors(
      () => this.client.patch<Device>(`/notifications/devices/${encodeSegment(deviceId)}`, request),
      ProviderError
    );
  }

  /** `DELETE /devices/:deviceId` — docs/notification.md "Unregister Device". Marks the device inactive. */
  unregister(deviceId: string): Promise<ApiResponse<NotificationActionResult>> {
    if (!deviceId) {
      throw new ValidationError('"deviceId" is required.');
    }
    return withNotificationErrors(
      () => this.client.delete<NotificationActionResult>(`/notifications/devices/${encodeSegment(deviceId)}`),
      ProviderError
    );
  }
}
