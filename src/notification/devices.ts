import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { ValidationError } from '../errors/index.js';
import { toNotificationQuery } from './client.js';
import { withNotificationErrors, ProviderError } from './errors.js';
import { IDevicesModule } from './interfaces.js';
import { DeviceListParams, DeviceRegisterRequest, DeviceUpdateRequest } from './requests.js';
import { NotificationActionResult } from './responses.js';
import { Device, NotificationPage } from './types.js';

/**
 * DevicesModule implements every `/v1/notifications/devices` endpoint
 * documented in docs/notification.md ("Devices"). Exposed at
 * `superso.notification.devices`.
 */
export class DevicesModule implements IDevicesModule {
  constructor(private readonly client: HttpClient) {}

  /** `POST /devices` — docs/notification.md "Register Device". Upserts by token — registering an existing token updates it. */
  register(request: DeviceRegisterRequest): Promise<ApiResponse<Device>> {
    if (!request.user_id) {
      throw new ValidationError('"user_id" is required.');
    }
    if (!request.device_token) {
      throw new ValidationError('"device_token" is required.');
    }
    if (!request.platform) {
      throw new ValidationError('"platform" is required.');
    }
    return withNotificationErrors(
      () => this.client.post<Device>('/notifications/devices', request),
      ProviderError
    );
  }

  /** `GET /devices` — docs/notification.md "List Devices". `user_id` is optional. */
  list(params?: DeviceListParams): Promise<ApiResponse<NotificationPage<Device>>> {
    return withNotificationErrors(
      () => this.client.get<NotificationPage<Device>>('/notifications/devices', { query: toNotificationQuery(params) }),
      ProviderError
    );
  }

  /** `PATCH /devices/:deviceId` — docs/notification.md "Update Device". All fields optional. */
  update(deviceId: string, request: DeviceUpdateRequest): Promise<ApiResponse<Device>> {
    return withNotificationErrors(
      () => this.client.patch<Device>(`/notifications/devices/${encodeSegment(deviceId)}`, request),
      ProviderError
    );
  }

  /** `DELETE /devices/:deviceId` — docs/notification.md "Unregister Device". Marks the device inactive. */
  unregister(deviceId: string): Promise<ApiResponse<NotificationActionResult>> {
    return withNotificationErrors(
      () => this.client.delete<NotificationActionResult>(`/notifications/devices/${encodeSegment(deviceId)}`),
      ProviderError
    );
  }
}
