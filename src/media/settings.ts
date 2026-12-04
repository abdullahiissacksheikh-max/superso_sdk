import { HttpClient } from '../client/index.js';
import { withMediaErrors } from './errors.js';
import { ISettingsModule } from './interfaces.js';
import { UpdateMediaSettingsRequest } from './requests.js';
import { MediaSettings } from './types.js';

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
}
