import { HttpClient } from '../client/index.js';
import { withMediaErrors } from './errors.js';
import { ISettingsModule } from './interfaces.js';
import { UpdateMediaSettingsRequest } from './requests.js';
import { CapabilitiesResponse, MediaSettings } from './types.js';
import { MediaRegion } from './responses.js';

/** SettingsModule — project media settings (`/media/settings`). */
export class SettingsModule implements ISettingsModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /media/settings` (R). */
  async get(): Promise<MediaSettings> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<MediaSettings>('/media/settings');
      return data;
    });
  }

  /**
   * `PUT /media/settings` (D) — partial update.
   *
   * Requires an API key with the **`delete` scope (a server key)**: read- or
   * write-scoped keys are rejected by the API-key middleware. Never ship a
   * delete-scoped key in a browser or mobile app — call this from your
   * backend only.
   */
  async update(request: UpdateMediaSettingsRequest): Promise<MediaSettings> {
    return withMediaErrors(async () => {
      const { data } = await this.client.put<MediaSettings>('/media/settings', request);
      return data;
    });
  }

  /**
   * `GET /media/capabilities` (R) — project capability profile (F04).
   *
   * Returns the live capability snapshot: enabled features, hard limits and
   * codec list. The same snapshot is frozen onto every new session at
   * creation time (`session.capability_snapshot`). Read the per-session
   * snapshot for reproducible capability assertions about a past session.
   */
  async getCapabilities(): Promise<CapabilitiesResponse> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<CapabilitiesResponse>('/media/capabilities');
      return data;
    });
  }

  /**
   * `GET /media/regions` (R, admin-only) — list regional scaling nodes (F11).
   *
   * Returns all configured regions for the project. Region management
   * (create/update/delete) is performed via the Admin API; this read method
   * is available to both SDK and admin clients.
   */
  async listRegions(): Promise<MediaRegion[]> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<MediaRegion[]>('/media/regions');
      return data;
    });
  }
}
