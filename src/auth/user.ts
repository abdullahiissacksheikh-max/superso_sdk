import { HttpClient } from '../client/index.js';
import { ValidationError } from '../errors/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { IUserModule } from './interfaces.js';
import { AuthUser, CreateUserRequest, DisabledUserResult, ListUsersQuery, UpdateProfileRequest, UserListResult } from './types.js';

/**
 * UserModule implements §10 User APIs from docs/auth.md — admin-level
 * endpoints for managing users within a project. Exposed at
 * `superso.auth.users`. Since backend ARCH-08 (SDK 0.6.0) a call is allowed
 * for either:
 *
 *  - a signed-in app admin (access token set) whom the project's policy for
 *    the action allows — `users.read`, `users.create`, `users.update`,
 *    `users.disable`, `users.delete` (all deny by default; e.g. a role in the
 *    project's own role collection). A denial is `PolicyDeniedError`
 *    (`error.policy`); acting on yourself (update/disable/delete) is 409; or
 *  - a trusted server key (or a legacy key with the exact `users:admin`
 *    scope) — server-side only.
 *
 * Never put a trusted or `users:admin` key in a browser or mobile app, and
 * never rely on a public key: without a permitted user token or a trusted
 * key the backend answers 403.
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

  /**
   * `POST /users` — creates an end user in the project (0.6.0). Requires a
   * signed-in app admin allowed by the project's `users.create` policy or a
   * trusted server key (see the class comment); never a public key in a
   * client. At least one of `email` or `phone` is required (checked before
   * any request; the backend answers 422 `CONTACT_REQUIRED` /
   * `INVALID_EMAIL`). Without `password` the user signs in through OTP or a
   * password reset. Duplicates are 409.
   */
  create(body: CreateUserRequest): Promise<ApiResponse<AuthUser>> {
    return Promise.resolve().then(() => {
      const email = body?.email?.trim() || undefined;
      const phone = body?.phone?.trim() || undefined;
      if (!email && !phone) {
        throw new ValidationError('auth.users.create() requires an email or a phone number.');
      }
      const payload: Record<string, unknown> = {};
      if (email) payload.email = email;
      if (phone) payload.phone = phone;
      if (body.fullName !== undefined) payload.full_name = body.fullName;
      if (body.password !== undefined) payload.password = body.password;
      if (body.metadata !== undefined) payload.metadata = body.metadata;
      return this.client.post<AuthUser>('/users', payload);
    });
  }
}
