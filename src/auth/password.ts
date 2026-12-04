import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { IPasswordModule } from './interfaces.js';
import { ForgotPasswordOptions, ResetPasswordRequest } from './types.js';

/**
 * PasswordModule implements the password-recovery endpoints documented
 * under §6 Email Authentication: forgot-password (§6.5) and reset-password
 * (§6.6). Exposed at `superso.auth.password`.
 */
export class PasswordModule implements IPasswordModule {
  constructor(private readonly client: HttpClient) {}

  /**
   * `POST /auth/email/forgot-password` — sends a numeric OTP reset code by
   * email (SMS is additionally sent if the project's notification policy
   * enables it). Always returns `200` regardless of whether the email is
   * registered, to prevent user-enumeration attacks. Password reset is
   * OTP-only — there is no reset-link flow.
   */
  forgot(email: string, options?: ForgotPasswordOptions): Promise<ApiResponse<null>> {
    return this.client.post<null>('/auth/email/forgot-password', { email, options });
  }

  /**
   * `POST /auth/email/reset-password` — validates the reset OTP and sets
   * the new password. Revokes all active sessions on success.
   */
  reset(body: ResetPasswordRequest): Promise<ApiResponse<null>> {
    return this.client.post<null>('/auth/email/reset-password', body);
  }
}
