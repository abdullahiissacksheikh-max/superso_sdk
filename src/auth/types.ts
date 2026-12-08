/**
 * Request and response types for the Auth module, mirrored exactly from
 * docs/auth.md. Field optionality reflects what each documented endpoint
 * actually returns — different endpoints return different subsets of the
 * user object, so only `id` and `provider` are guaranteed on `AuthUser`.
 */

import { KnownOtpPurpose } from './otp.js';

// ── User / Session / Tokens ────────────────────────────────────────────

export interface AuthUser {
  id: string;
  public_id?: string;
  project_id?: string;
  email?: string | null;
  phone?: string | null;
  full_name?: string | null;
  username?: string | null;
  avatar_url?: string | null;
  country?: string | null;
  timezone?: string | null;
  /** Owner-assigned profile label; never grants platform or API permissions. */
  role?: string;
  /** Project-defined fields visible to this caller. */
  metadata?: Record<string, unknown>;
  provider: 'email' | 'phone' | 'google' | 'facebook' | string;
  verified?: boolean;
  phone_verified?: boolean;
  disabled?: boolean;
  last_login_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

/** Access/refresh token pair issued by SuperAuth. */
export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

/** `data` payload of register/login/phone-login — a user plus a token pair. */
export interface AuthSession extends AuthTokens {
  user: AuthUser;
}

/** `data` payload returned by `PATCH /auth/profile`. */
export interface AuthProfile {
  id: string;
  full_name?: string | null;
  username?: string | null;
  avatar_url?: string | null;
  country?: string | null;
  timezone?: string | null;
  metadata?: Record<string, unknown>;
  updated_at?: string;
}

/** `data` payload returned by `POST /users/disable` and `POST /users/enable`. */
export interface DisabledUserResult {
  id: string;
  disabled: boolean;
}

/** `data` payload returned by `GET /users`. */
export interface UserListResult {
  users: AuthUser[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

// ── Mission-requested reusable response aliases ────────────────────────
// (ApiResponse<T>, Pagination, ApiError already live in the shared ../types)

export type RegisterResponse = AuthSession;
export type LoginResponse = AuthSession;

// ── OAuth completion handoff (start / complete) ─────────────────────────

export interface OAuthStartRequest {
  /** App URL to return to. Must be on the project's redirect allowlist. */
  redirect_uri: string;
  /** base64url(SHA-256(code_verifier)) without padding (S256). */
  code_challenge: string;
}

export interface OAuthStartResponse {
  /** Open this in the user's browser. */
  authorization_url: string;
  /** Lifetime of the started flow, in seconds. */
  expires_in: number;
}

export interface OAuthCompleteRequest {
  /** Single-use `code` from the redirect back to `redirect_uri`. */
  code: string;
  /** The verifier whose challenge was sent to `start`. */
  code_verifier: string;
}
export type RefreshResponse = AuthTokens;
/** OTP send/verify endpoints all return `data: null` — the outcome is
 *  carried entirely in `success` and `message`. */
export type OtpResponse = null;

// ── §5 Core session request bodies ──────────────────────────────────────

export interface RegisterOptions {
  sendWelcomeEmail?: boolean;
  sendVerificationEmail?: boolean;
  sendWelcomeSMS?: boolean;
}

export interface RegisterRequest {
  email: string;
  password: string;
  name?: string;
  metadata?: Record<string, unknown>;
  options?: RegisterOptions;
}

export interface LoginOptions {
  sendLoginAlertEmail?: boolean;
  sendLoginAlertSMS?: boolean;
}

export interface LoginRequest {
  email: string;
  password: string;
  options?: LoginOptions;
}

export interface UpdateProfileRequest {
  full_name?: string;
  username?: string;
  avatar_url?: string;
  country?: string;
  timezone?: string;
  metadata?: Record<string, unknown>;
}

// ── §6 Email authentication request bodies ──────────────────────────────

export interface ForgotPasswordOptions {
  sendPasswordResetEmail?: boolean;
  sendPasswordResetSMS?: boolean;
}

export interface ForgotPasswordRequest {
  email: string;
  options?: ForgotPasswordOptions;
}

export interface ResetPasswordRequest {
  email: string;
  code: string;
  new_password: string;
}

export interface ChangeEmailRequest {
  new_email: string;
  /** Required for password accounts. A recently signed-in phone-only account may omit it. */
  password?: string;
}

export interface ConfirmEmailChangeRequest {
  new_email: string;
  code: string;
}

export interface SendEmailOtpRequest {
  email: string;
  purpose?: KnownOtpPurpose | string;
}

export interface VerifyEmailOtpRequest {
  email: string;
  code: string;
  purpose?: KnownOtpPurpose | string;
}

// ── §9 Phone authentication request bodies ──────────────────────────────

export interface SendPhoneOtpRequest {
  phone: string;
  purpose?: KnownOtpPurpose | string;
}

export interface VerifyPhoneOtpRequest {
  phone: string;
  code: string;
  purpose?: KnownOtpPurpose | string;
}

export interface PhoneLoginOptions {
  sendLoginAlertSMS?: boolean;
}

export interface PhoneLoginRequest {
  phone: string;
  code: string;
  options?: PhoneLoginOptions;
  /** Custom fields for a first-time phone account. Omit on existing-account login. */
  metadata?: Record<string, unknown>;
}

export interface ChangePhoneRequest {
  new_phone: string;
  password?: string;
}

export interface ConfirmPhoneChangeRequest {
  new_phone: string;
  code: string;
}

// ── §10 User management ──────────────────────────────────────────────────

/**
 * `POST /users` body (0.6.0, backend ARCH-08 `users.create`). At least one of
 * `email` or `phone` is required (else 422 `CONTACT_REQUIRED`). Without a
 * `password` the user signs in through OTP or password-reset flows. Role,
 * verification flags and provider identities cannot be set here.
 */
export interface CreateUserRequest {
  email?: string;
  phone?: string;
  /** Sent as `full_name`. */
  fullName?: string;
  password?: string;
  metadata?: Record<string, unknown>;
}

export interface ListUsersQuery {
  page?: number;
  limit?: number;
  search?: string;
  provider?: 'email' | 'phone' | 'google' | 'facebook' | string;
  status?: 'active' | 'disabled' | 'unverified' | string;
}

// ── Devices (`/auth/devices*`, signed-in user) ───────────────────────────

/** A device the signed-in user has signed in from (`GET /auth/devices`). */
export interface AuthDevice {
  id: string;
  user_id: string;
  project_id: string;
  device_name: string;
  device_type: 'desktop' | 'mobile' | 'tablet' | 'unknown' | string;
  browser: string;
  browser_version: string | null;
  os: string;
  os_version: string | null;
  user_agent: string;
  platform: string | null;
  app_version: string | null;
  sdk_version: string | null;
  last_ip: string | null;
  country: string | null;
  city: string | null;
  timezone: string | null;
  region: string | null;
  asn: string | null;
  isp: string | null;
  is_emulator: boolean;
  trusted: boolean;
  trusted_at: string | null;
  fingerprint: string | null;
  login_count: number;
  is_new_device: boolean;
  first_seen_at: string;
  last_seen_at: string;
  /** True for the device whose fingerprint matches the current request. */
  is_current: boolean;
}
