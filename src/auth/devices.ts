import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { IAuthDevicesModule } from './interfaces.js';
import { AuthDevice } from './types.js';

/**
 * AuthDevicesModule (0.6.0) manages the signed-in user's own devices —
 * `GET /auth/devices`, `POST|DELETE /auth/devices/:id/trust`. Requires an
 * access token (`superso.setAccessToken()`); without one the backend answers
 * 401. Exposed at `superso.auth.devices`. Unrelated to push-notification
 * devices (`superso.notification.devices`).
 */
export class AuthDevicesModule implements IAuthDevicesModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /auth/devices` — the user's devices; `is_current` marks this one. */
  list(): Promise<ApiResponse<AuthDevice[]>> {
    return this.client.get<AuthDevice[]>('/auth/devices');
  }

  /** `POST /auth/devices/:id/trust` — marks one of the user's devices as trusted. */
  trust(deviceId: string): Promise<ApiResponse<null>> {
    return Promise.resolve().then(() => this.client.post<null>(`/auth/devices/${encodeSegment(deviceId)}/trust`));
  }

  /** `DELETE /auth/devices/:id/trust` — removes trust from one of the user's devices. */
  untrust(deviceId: string): Promise<ApiResponse<null>> {
    return Promise.resolve().then(() => this.client.delete<null>(`/auth/devices/${encodeSegment(deviceId)}/trust`));
  }
}
