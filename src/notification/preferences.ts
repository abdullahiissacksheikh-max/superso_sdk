import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { toNotificationQuery, withOptionalUserId } from './client.js';
import { withNotificationErrors, ProviderError } from './errors.js';
import { IPreferencesModule } from './interfaces.js';
import {
  PreferenceGetParams,
  PreferenceListParams,
  PreferencePreviewRequest,
  PreferenceResetRequest,
  PreferenceUpdateRequest,
} from './requests.js';
import { PreferencePreviewResult, PreferenceResetResult } from './responses.js';
import {
  DeliveryFrequencyOption,
  LanguageOption,
  NotificationPage,
  NotificationPreference,
  PreferenceCategory,
  TimezoneOption,
} from './types.js';

/**
 * PreferencesModule implements every `/v1/notifications/preferences*`
 * endpoint documented in docs/notification.md ("Preferences" and
 * "Notification Preferences (Enterprise)"). Exposed at
 * `superso.notification.preferences`.
 *
 * Preferences are user-scoped like the inbox (backend, SDK 0.7.0): with a
 * signed-in user the user id comes from the access token, so `user_id` is
 * optional everywhere and sent only when given; a different `user_id` is
 * rejected with 403 `FORBIDDEN_USER`. Without a token only a trusted server
 * key may name a user (enforced projects answer 401 `MISSING_ACCESS_TOKEN`).
 * Project-wide listings (`list()`, `listAll()`) need a trusted server key.
 */
export class PreferencesModule implements IPreferencesModule {
  constructor(private readonly client: HttpClient) {}

  /**
   * `GET /preferences/all` — every user's preferences. Requires a trusted
   * server key (403 `TRUSTED_KEY_REQUIRED` → `TrustedKeyRequiredError`
   * otherwise, including for a signed-in user). For the signed-in user use
   * `get()`. Never accepts `user_id`.
   */
  listAll(params?: PreferenceListParams): Promise<ApiResponse<NotificationPage<NotificationPreference>>> {
    return withNotificationErrors(
      () =>
        this.client.get<NotificationPage<NotificationPreference>>('/notifications/preferences/all', {
          query: toNotificationQuery(params),
        }),
      ProviderError
    );
  }

  /**
   * `GET /preferences` (no `user_id`) — project-wide listing for a trusted
   * server key. With a signed-in user the backend scopes the call to that
   * user (it then returns one preference record, not a page) — use `get()`
   * instead.
   */
  list(params?: PreferenceListParams): Promise<ApiResponse<NotificationPage<NotificationPreference>>> {
    return withNotificationErrors(
      () =>
        this.client.get<NotificationPage<NotificationPreference>>('/notifications/preferences', {
          query: toNotificationQuery(params),
        }),
      ProviderError
    );
  }

  /**
   * `GET /preferences` — the signed-in user's preferences (or, with a trusted
   * server key, `params.user_id`'s). `user_id` is sent only when given.
   * Returns factory defaults if the user has no saved record.
   */
  get(params?: PreferenceGetParams): Promise<ApiResponse<NotificationPreference>> {
    return withNotificationErrors(
      () =>
        this.client.get<NotificationPreference>('/notifications/preferences', {
          query: params?.user_id ? { user_id: params.user_id } : undefined,
        }),
      ProviderError
    );
  }

  /** `PATCH /preferences` — docs/notification.md "Update Preferences". Every field is optional (PATCH semantics); `user_id` is sent only when given. */
  update(request: PreferenceUpdateRequest = {}): Promise<ApiResponse<NotificationPreference>> {
    return withNotificationErrors(
      () => this.client.patch<NotificationPreference>('/notifications/preferences', withOptionalUserId(request)),
      ProviderError
    );
  }

  /** `POST /preferences/reset` — docs/notification.md "Reset Preferences". Deletes the stored record and returns platform defaults. */
  reset(request: PreferenceResetRequest = {}): Promise<ApiResponse<PreferenceResetResult>> {
    return withNotificationErrors(
      () => this.client.post<PreferenceResetResult>('/notifications/preferences/reset', withOptionalUserId(request)),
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

  /**
   * `GET /preferences/categories` — the project's notification categories
   * with their state for one user. `userId` is optional: with a signed-in
   * end user the backend takes it from the access token, so `user_id` is
   * only sent when given (a trusted server key reading another user).
   * Added in 0.7.0.
   */
  categories(userId?: string): Promise<ApiResponse<PreferenceCategory[]>> {
    return withNotificationErrors(
      () =>
        this.client.get<PreferenceCategory[]>('/notifications/preferences/categories', {
          query: userId ? { user_id: userId } : undefined,
        }),
      ProviderError
    );
  }

  /** `GET /preferences/languages` — supported preferred-language options. Added in 0.7.0. */
  languages(): Promise<ApiResponse<LanguageOption[]>> {
    return withNotificationErrors(
      () => this.client.get<LanguageOption[]>('/notifications/preferences/languages'),
      ProviderError
    );
  }

  /**
   * `POST /preferences/preview` — simulates the preference gate for a
   * channel/category without sending anything. `user_id` is optional (see
   * `categories()`); it is omitted from the body when not given.
   * Added in 0.7.0.
   */
  preview(request: PreferencePreviewRequest = {}): Promise<ApiResponse<PreferencePreviewResult>> {
    const body: PreferencePreviewRequest = {};
    if (request.user_id) body.user_id = request.user_id;
    if (request.channel) body.channel = request.channel;
    if (request.category) body.category = request.category;
    return withNotificationErrors(
      () => this.client.post<PreferencePreviewResult>('/notifications/preferences/preview', body),
      ProviderError
    );
  }
}
