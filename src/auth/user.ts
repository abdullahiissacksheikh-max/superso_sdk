import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { IUserModule } from './interfaces.js';
import { AuthUser, DisabledUserResult, ListUsersQuery, UpdateProfileRequest, UserListResult } from './types.js';

/**
 * UserModule implements §10 User APIs from docs/auth.md — admin-level
 * endpoints for managing users within a project. These are typically
 * called only from a trusted backend using an API key with the exact
 * `users:admin` scope plus the action's `read`/`write`/`delete` permission.
 * Never put that key in a browser or mobile app. Exposed at
 * `superso.auth.users`.
 */
export class UserModule implements IUserModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /users` — paginated, filterable list of users in the project. */
  list(query?: ListUsersQuery): Promise<ApiResponse<UserListResult>> {
    return this.client.get<UserListResult>('/users', {
      query: query as Record<string, string | number | boolean | undefined> | undefined,
    });
  }

  /** `GET /users/:id` */
  get(id: string): Promise<ApiResponse<AuthUser>> {
    return Promise.resolve().then(() => this.client.get<AuthUser>(`/users/${encodeSegment(id)}`));
  }

  /** `PATCH /users/:id` */
  update(id: string, body: UpdateProfileRequest): Promise<ApiResponse<AuthUser>> {
    return Promise.resolve().then(() => this.client.patch<AuthUser>(`/users/${encodeSegment(id)}`, body));
  }

  /** `DELETE /users/:id` — soft-deletes the user and revokes all sessions. */
  delete(id: string): Promise<ApiResponse<null>> {
    return Promise.resolve().then(() => this.client.delete<null>(`/users/${encodeSegment(id)}`));
  }

  /** `POST /users/disable` — prevents login without deleting the account. */
  disable(userId: string): Promise<ApiResponse<DisabledUserResult>> {
    return this.client.post<DisabledUserResult>('/users/disable', { user_id: userId });
  }

  /** `POST /users/enable` — re-enables a previously disabled account. */
  enable(userId: string): Promise<ApiResponse<DisabledUserResult>> {
    return this.client.post<DisabledUserResult>('/users/enable', { user_id: userId });
  }
}
