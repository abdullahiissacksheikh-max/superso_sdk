import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { toNotificationQuery } from './client.js';
import { InboxError, withNotificationErrors } from './errors.js';
import { IInboxModule } from './interfaces.js';
import {
  InboxCategoriesParams,
  InboxCountParams,
  InboxHistoryParams,
  InboxListParams,
  InboxSearchParams,
  InboxUserScopedRequest,
} from './requests.js';
import { InboxActionResult, InboxCountResult } from './responses.js';
import { InboxItem, InboxList } from './types.js';

/**
 * InboxModule implements every `/v1/notifications/inbox*` endpoint
 * documented in docs/notification.md ("In-App Inbox"). Exposed at
 * `superso.notification.inbox`.
 *
 * `list()` maps to `GET /inbox` (project-wide when no `user_id` is passed,
 * user-specific otherwise — docs/notification.md "List Inbox — Project-wide
 * (Admin)" / "List Inbox — User-specific"). `listAll()` maps to the explicit
 * `GET /inbox/all` variant, which never accepts a `user_id`
 * (docs/notification.md "List Inbox — All Items").
 *
 * Ownership (backend ARCH-08, SDK 0.6.0): with a signed-in user (access
 * token set) the backend takes the inbox owner from the token, so `user_id`
 * is optional everywhere and is sent only when you pass it. A `user_id` that
 * differs from the signed-in user is rejected with 403 `FORBIDDEN_USER`
 * (`error.backendCode`). Without a token only a trusted server key may act
 * on an explicit `user_id`; otherwise the project's enforcement mode answers
 * 401 `MISSING_ACCESS_TOKEN` (`UserTokenRequiredError`) or, in report-only
 * mode, logs and continues. Non-trusted callers never get a project-wide
 * listing: `list()` without a user answers 400 `USER_ID_REQUIRED` and
 * `listAll()` 403 `TRUSTED_KEY_REQUIRED` (`TrustedKeyRequiredError`).
 */
export class InboxModule implements IInboxModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /inbox` (optionally `?user_id=`) — the signed-in user's inbox; `user_id` is sent only when given. Project-wide only for a trusted server key. */
  list(params?: InboxListParams): Promise<ApiResponse<InboxList>> {
    return withNotificationErrors(
      () => this.client.get<InboxList>('/notifications/inbox', { query: toNotificationQuery(params) }),
      InboxError
    );
  }

  /** `GET /inbox/all` — docs/notification.md "List Inbox — All Items". Never accepts `user_id`. Project-wide only for a trusted server key (otherwise 403 `TRUSTED_KEY_REQUIRED`); a signed-in user gets their own inbox. */
  listAll(params?: Omit<InboxListParams, 'user_id'>): Promise<ApiResponse<InboxList>> {
    return withNotificationErrors(
      () => this.client.get<InboxList>('/notifications/inbox/all', { query: toNotificationQuery(params) }),
      InboxError
    );
  }

  /** `GET /inbox/:id` — docs/notification.md "Get Inbox Item". */
  get(id: string): Promise<ApiResponse<InboxItem>> {
    return withNotificationErrors(
      () => this.client.get<InboxItem>(`/notifications/inbox/${encodeSegment(id)}`),
      InboxError
    );
  }

  /** `PATCH /inbox/:id/read` — docs/notification.md "Mark as Read". */
  read(id: string): Promise<ApiResponse<InboxActionResult>> {
    return withNotificationErrors(
      () => this.client.patch<InboxActionResult>(`/notifications/inbox/${encodeSegment(id)}/read`),
      InboxError
    );
  }

  /** `PATCH /inbox/:id/unread` — docs/notification.md "Mark as Unread". */
  unread(id: string): Promise<ApiResponse<InboxActionResult>> {
    return withNotificationErrors(
      () => this.client.patch<InboxActionResult>(`/notifications/inbox/${encodeSegment(id)}/unread`),
      InboxError
    );
  }

  /** `PATCH /inbox/read-all` — docs/notification.md "Mark All as Read". `userId` is optional with a signed-in user (taken from the token); a trusted server key must pass it. */
  readAll(userId?: string): Promise<ApiResponse<InboxActionResult>> {
    const body: InboxUserScopedRequest = userId === undefined ? {} : { user_id: userId };
    return withNotificationErrors(
      () => this.client.patch<InboxActionResult>('/notifications/inbox/read-all', body),
      InboxError
    );
  }

  /** `PATCH /inbox/:id/archive` — docs/notification.md "Archive / Restore". */
  archive(id: string): Promise<ApiResponse<InboxActionResult>> {
    return withNotificationErrors(
      () => this.client.patch<InboxActionResult>(`/notifications/inbox/${encodeSegment(id)}/archive`),
      InboxError
    );
  }

  /** `PATCH /inbox/:id/restore` — docs/notification.md "Archive / Restore". */
  restore(id: string): Promise<ApiResponse<InboxActionResult>> {
    return withNotificationErrors(
      () => this.client.patch<InboxActionResult>(`/notifications/inbox/${encodeSegment(id)}/restore`),
      InboxError
    );
  }

  /** `PATCH /inbox/archive-all` — docs/notification.md "Archive / Restore". `userId` is optional with a signed-in user (taken from the token); a trusted server key must pass it. */
  archiveAll(userId?: string): Promise<ApiResponse<InboxActionResult>> {
    const body: InboxUserScopedRequest = userId === undefined ? {} : { user_id: userId };
    return withNotificationErrors(
      () => this.client.patch<InboxActionResult>('/notifications/inbox/archive-all', body),
      InboxError
    );
  }

  /** `PATCH /inbox/:id/star` — docs/notification.md "Star / Unstar". */
  star(id: string): Promise<ApiResponse<InboxActionResult>> {
    return withNotificationErrors(
      () => this.client.patch<InboxActionResult>(`/notifications/inbox/${encodeSegment(id)}/star`),
      InboxError
    );
  }

  /** `PATCH /inbox/:id/unstar` — docs/notification.md "Star / Unstar". */
  unstar(id: string): Promise<ApiResponse<InboxActionResult>> {
    return withNotificationErrors(
      () => this.client.patch<InboxActionResult>(`/notifications/inbox/${encodeSegment(id)}/unstar`),
      InboxError
    );
  }

  /** `POST /inbox/:id/click` — docs/notification.md "Track Click". Sets `clicked = true` / `clicked_at`. */
  click(id: string): Promise<ApiResponse<InboxActionResult>> {
    return withNotificationErrors(
      () => this.client.post<InboxActionResult>(`/notifications/inbox/${encodeSegment(id)}/click`),
      InboxError
    );
  }

  /** `GET /inbox/count` — docs/notification.md "Inbox Counts". `user_id` is optional (the signed-in user when omitted; project-wide only for trusted server keys). */
  count(params?: InboxCountParams): Promise<ApiResponse<InboxCountResult>> {
    return withNotificationErrors(
      () => this.client.get<InboxCountResult>('/notifications/inbox/count', { query: toNotificationQuery(params) }),
      InboxError
    );
  }

  /** `GET /inbox/categories` — docs/notification.md "Inbox Categories". `user_id` is optional. */
  categories(params?: InboxCategoriesParams): Promise<ApiResponse<string[]>> {
    return withNotificationErrors(
      () => this.client.get<string[]>('/notifications/inbox/categories', { query: toNotificationQuery(params) }),
      InboxError
    );
  }

  /** `GET /inbox/history` — docs/notification.md "Inbox History (includes deleted)". */
  history(params?: InboxHistoryParams): Promise<ApiResponse<InboxList>> {
    return withNotificationErrors(
      () => this.client.get<InboxList>('/notifications/inbox/history', { query: toNotificationQuery(params) }),
      InboxError
    );
  }

  /** `GET /inbox/search` — docs/notification.md "Full-text Search". Searches title and body. */
  search(params: InboxSearchParams): Promise<ApiResponse<InboxList>> {
    return withNotificationErrors(
      () => this.client.get<InboxList>('/notifications/inbox/search', { query: toNotificationQuery(params) }),
      InboxError
    );
  }

  /** `DELETE /inbox/:id` — docs/notification.md "Delete Inbox Item" (soft-delete). */
  delete(id: string): Promise<ApiResponse<InboxActionResult>> {
    return withNotificationErrors(
      () => this.client.delete<InboxActionResult>(`/notifications/inbox/${encodeSegment(id)}`),
      InboxError
    );
  }

  /** `DELETE /inbox/:id/permanent` — docs/notification.md "Delete Inbox Item" (permanent removal). */
  deletePermanent(id: string): Promise<ApiResponse<InboxActionResult>> {
    return withNotificationErrors(
      () => this.client.delete<InboxActionResult>(`/notifications/inbox/${encodeSegment(id)}/permanent`),
      InboxError
    );
  }

  /** `DELETE /inbox/delete-all` — docs/notification.md "Delete Inbox Item" (soft-delete all for a user). `userId` is optional with a signed-in user (taken from the token); a trusted server key must pass it. */
  deleteAll(userId?: string): Promise<ApiResponse<InboxActionResult>> {
    const body: InboxUserScopedRequest = userId === undefined ? {} : { user_id: userId };
    return withNotificationErrors(
      () => this.client.delete<InboxActionResult>('/notifications/inbox/delete-all', body),
      InboxError
    );
  }
}
