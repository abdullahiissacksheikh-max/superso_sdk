import { HttpClient } from '../client/index.js';
import { withMediaErrors } from './errors.js';
import { IMediaAnalyticsModule } from './interfaces.js';
import { MediaOverview } from './types.js';

/** MediaAnalyticsModule — `GET /media/overview` (R). */
export class MediaAnalyticsModule implements IMediaAnalyticsModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /media/overview` (R) — live dashboard summary incl. `permission_stats`. */
  async overview(): Promise<MediaOverview> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<MediaOverview>('/media/overview');
      return data;
    });
  }
}
