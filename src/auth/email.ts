import { HttpClient } from '../client/index.js';
import { withSessionCapture } from './capture.js';
import { ApiResponse } from '../types/index.js';
import { IEmailModule } from './interfaces.js';
import {
  ChangeEmailRequest,
  ConfirmEmailChangeRequest,
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  RegisterResponse,
  SendEmailOtpRequest,
  VerifyEmailOtpRequest,
} from './types.js';

/**
 * EmailModule implements §6 Email Authentication from docs/auth.md.
 * Exposed at `superso.auth.email`. `register`/`login` are identical to the
 * top-level `superso.auth.register()`/`login()` — both URLs are documented
 * and kept so callers can use whichever is more explicit in their codebase.
 */
export class EmailModule implements IEmailModule {
  constructor(private readonly client: HttpClient) {}

  /** `POST /auth/email/register` */
  register(body: RegisterRequest): Promise<ApiResponse<RegisterResponse>> {
    return withSessionCapture(this.client, this.client.post<RegisterResponse>('/auth/email/register', body));
  }

  /** `POST /auth/email/login` */
  login(body: LoginRequest): Promise<ApiResponse<LoginResponse>> {
    return withSessionCapture(this.client, this.client.post<LoginResponse>('/auth/email/login', body));
  }

  /**
   * `POST /auth/email/send-verification` — sends a numeric OTP to the given
   * address. Enterprise v0.3.1: email verification is OTP-only — there is no
   * verification-link flow to opt into or out of.
   */
  sendVerification(email: string): Promise<ApiResponse<null>> {
    return this.client.post<null>('/auth/email/send-verification', { email });
  }

  /**
   * `POST /auth/email/verify` — confirms the address by submitting the OTP
   * sent via {@link sendVerification}.
   */
  verify(email: string, code: string): Promise<ApiResponse<null>> {
    return this.client.post<null>('/auth/email/verify', { email, code });
  }

  /**
   * `POST /auth/email/change` — initiates an email address change. Sends a
   * verification OTP to the new address. Requires an active access token.
   * Password accounts must supply their password. Phone-only accounts may
   * omit it after a recent sign-in; the server enforces reauthentication.
   */
  change(body: ChangeEmailRequest): Promise<ApiResponse<null>> {
    return this.client.post<null>('/auth/email/change', body);
  }

  /**
   * `POST /auth/email/confirm-change` — completes the email address change
   * by validating the OTP sent to the new address.
   */
  confirmChange(body: ConfirmEmailChangeRequest): Promise<ApiResponse<null>> {
    return this.client.post<null>('/auth/email/confirm-change', body);
  }

  /** `POST /auth/email/send-otp` — generic OTP for custom flows (e.g. MFA). */
  sendOTP(body: SendEmailOtpRequest): Promise<ApiResponse<null>> {
    return this.client.post<null>('/auth/email/send-otp', body);
  }

  /** `POST /auth/email/verify-otp` — validates a generic OTP for a purpose. */
  verifyOTP(body: VerifyEmailOtpRequest): Promise<ApiResponse<null>> {
    return this.client.post<null>('/auth/email/verify-otp', body);
  }
}
