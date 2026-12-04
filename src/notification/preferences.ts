import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { ValidationError } from '../errors/index.js';
import { toNotificationQuery } from './client.js';
import { withNotificationErrors, ProviderError } from './errors.js';
import { IPreferencesModule } from './interfaces.js';
import {
  PreferenceGetParams,
  PreferenceListParams,
  PreferenceResetRequest,
  PreferenceUpdateRequest,
} from './requests.js';
import { PreferenceResetResult } from './responses.js';
import { DeliveryFrequencyOption, NotificationPage, NotificationPreference, TimezoneOption } from './types.js';

/**
 * PreferencesModule implements every `/v1/notifications/preferences*`
 * endpoint documented in docs/notification.md ("Preferences" and
 * "Notification Preferences (Enterprise)"). Exposed at
 * `superso.notification.preferences`.
 */
export class PreferencesModule implements IPreferencesModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /preferences/all` — docs/notification.md "List Preferences — All Users (`/all`)". Never accepts `user_id`. */
  listAll(params?: PreferenceListParams): Promise<ApiResponse<NotificationPage<NotificationPreference>>> {
    return withNotificationErrors(
      () =>
        this.client.get<NotificationPage<NotificationPreference>>('/notifications/preferences/all', {
          query: toNotificationQuery(params),
        }),
      ProviderError
    );
  }

  /** `GET /preferences` (no `user_id`) — docs/notification.md "List Preferences — Project-wide (Admin)". */
  list(params?: PreferenceListParams): Promise<ApiResponse<NotificationPage<NotificationPreference>>> {
    return withNotificationErrors(
      () =>
        this.client.get<NotificationPage<NotificationPreference>>('/notifications/preferences', {
          query: toNotificationQuery(params),
        }),
      ProviderError
    );
  }

  /** `GET /preferences?user_id=` — docs/notification.md "Get Preferences — User-specific". Returns factory defaults if the user has no saved record. */
  get(params: PreferenceGetParams): Promise<ApiResponse<NotificationPreference>> {
    if (!params.user_id) {
      throw new ValidationError('"user_id" is required.');
    }
    return withNotificationErrors(
      () => this.client.get<NotificationPreference>('/notifications/preferences', { query: toNotificationQuery(params) }),
      ProviderError
    );
  }

  /** `PATCH /preferences` — docs/notification.md "Update Preferences". `user_id` is required; every other field is optional (PATCH semantics). */
  update(request: PreferenceUpdateRequest): Promise<ApiResponse<NotificationPreference>> {
    if (!request.user_id) {
      throw new ValidationError('"user_id" is required.');
    }
    return withNotificationErrors(
      () => this.client.patch<NotificationPreference>('/notifications/preferences', request),
      ProviderError
    );
  }

  /** `POST /preferences/reset` — docs/notification.md "Reset Preferences". Deletes the stored record and returns platform defaults. */
  reset(request: PreferenceResetRequest): Promise<ApiResponse<PreferenceResetResult>> {
    if (!request.user_id) {
      throw new ValidationError('"user_id" is required.');
    }
    return withNotificationErrors(
      () => this.client.post<PreferenceResetResult>('/notifications/preferences/reset', request),
      ProviderError
    );
  }

  /** `GET /preferences/defaults` — docs/notification.md "Get Defaults". Read-only; does not touch the database. */
  defaults(): Promise<ApiResponse<NotificationPreference>> {
    return withNotificationErrors(
      () => this.client.get<NotificationPreference>('/notifications/preferences/defaults'),
      ProviderError
    );
  }

  /** `GET /preferences/timezones` — docs/notification.md "Get Timezones". */
  timezones(): Promise<ApiResponse<TimezoneOption[]>> {
    return withNotificationErrors(
      () => this.client.get<TimezoneOption[]>('/notifications/preferences/timezones'),
      ProviderError
    );
  }

  /** `GET /preferences/frequencies` — docs/notification.md "Get Delivery Frequencies". */
  frequencies(): Promise<ApiResponse<DeliveryFrequencyOption[]>> {
    return withNotificationErrors(
      () => this.client.get<DeliveryFrequencyOption[]>('/notifications/preferences/frequencies'),
      ProviderError
    );
  }
}
