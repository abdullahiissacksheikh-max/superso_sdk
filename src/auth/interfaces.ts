/**
 * Contracts for every Auth submodule. Keeping these separate from types.ts
 * (data shapes) documents the public surface of session.ts, profile.ts,
 * password.ts, email.ts, phone.ts, google.ts, facebook.ts, user.ts, and
 * tokens.ts in one place, and lets index.ts compose them without reaching
 * into implementation details.
 */

import { ApiResponse } from '../types/index.js';
import {
  AuthDevice,
  AuthProfile,
  AuthTokens,
  AuthUser,
  ChangeEmailRequest,
  ChangePhoneRequest,
  ConfirmEmailChangeRequest,
  ConfirmPhoneChangeRequest,
  CreateUserRequest,
  DisabledUserResult,
  ForgotPasswordOptions,
  ListUsersQuery,
  LoginRequest,
  LoginResponse,
  OAuthCompleteRequest,
  OAuthStartRequest,
  OAuthStartResponse,
  PhoneLoginRequest,
  RegisterRequest,
  RegisterResponse,
  ResetPasswordRequest,
  SendEmailOtpRequest,
  SendPhoneOtpRequest,
  UpdateProfileRequest,
  UserListResult,
  VerifyEmailOtpRequest,
  VerifyPhoneOtpRequest,
} from './types.js';

/** §5 Core Authentication — register/login/logout/refresh/me/deleteAccount. */
export interface ISessionModule {
  register(body: RegisterRequest): Promise<ApiResponse<RegisterResponse>>;
  login(body: LoginRequest): Promise<ApiResponse<LoginResponse>>;
  logout(refreshToken?: string): Promise<ApiResponse<null>>;
  refresh(refreshToken?: string): Promise<ApiResponse<AuthTokens>>;
  me(): Promise<ApiResponse<AuthUser>>;
  deleteAccount(): Promise<ApiResponse<null>>;
}

/** `PATCH /auth/profile`. */
export interface IProfileModule {
  update(body: UpdateProfileRequest): Promise<ApiResponse<AuthProfile>>;
}

/** Password recovery — backed by the `/auth/email/*-password` endpoints. */
export interface IPasswordModule {
  forgot(email: string, options?: ForgotPasswordOptions): Promise<ApiResponse<null>>;
  reset(body: ResetPasswordRequest): Promise<ApiResponse<null>>;
}

/** §6 Email Authentication. */
export interface IEmailModule {
  register(body: RegisterRequest): Promise<ApiResponse<RegisterResponse>>;
  login(body: LoginRequest): Promise<ApiResponse<LoginResponse>>;
  sendVerification(email: string): Promise<ApiResponse<null>>;
  verify(email: string, code: string): Promise<ApiResponse<null>>;
  change(body: ChangeEmailRequest): Promise<ApiResponse<null>>;
  confirmChange(body: ConfirmEmailChangeRequest): Promise<ApiResponse<null>>;
  sendOTP(body: SendEmailOtpRequest): Promise<ApiResponse<null>>;
  verifyOTP(body: VerifyEmailOtpRequest): Promise<ApiResponse<null>>;
}

/** §9 Phone Authentication. */
export interface IPhoneModule {
  sendOTP(body: SendPhoneOtpRequest): Promise<ApiResponse<null>>;
  verifyOTP(body: VerifyPhoneOtpRequest): Promise<ApiResponse<null>>;
  login(body: PhoneLoginRequest): Promise<ApiResponse<LoginResponse>>;
  change(body: ChangePhoneRequest): Promise<ApiResponse<null>>;
  confirmChange(body: ConfirmPhoneChangeRequest): Promise<ApiResponse<null>>;
}

/** §7/§8 OAuth (Google, Facebook). */
export interface IOAuthModule {
  start(body: OAuthStartRequest): Promise<ApiResponse<OAuthStartResponse>>;
  complete(body: OAuthCompleteRequest): Promise<ApiResponse<LoginResponse>>;
  /** @deprecated Cannot work; use `start` and `complete`. */
  signIn(): string;
}

/** §10 User APIs — admin-level user management. */
export interface IUserModule {
  list(query?: ListUsersQuery): Promise<ApiResponse<UserListResult>>;
  get(id: string): Promise<ApiResponse<AuthUser>>;
  update(id: string, body: UpdateProfileRequest): Promise<ApiResponse<AuthUser>>;
  delete(id: string): Promise<ApiResponse<null>>;
  disable(userId: string): Promise<ApiResponse<DisabledUserResult>>;
  enable(userId: string): Promise<ApiResponse<DisabledUserResult>>;
  create(body: CreateUserRequest): Promise<ApiResponse<AuthUser>>;
}

/** Devices of the signed-in user, exposed at `superso.auth.devices`. */
export interface IAuthDevicesModule {
  list(): Promise<ApiResponse<AuthDevice[]>>;
  trust(deviceId: string): Promise<ApiResponse<null>>;
  untrust(deviceId: string): Promise<ApiResponse<null>>;
}

/** Token accessors exposed at `superso.auth.tokens`. Delegates entirely to
 *  the shared HttpClient/SupersoConfig — holds no state of its own. */
export interface ITokensModule {
  setAccessToken(token: string): void;
  getAccessToken(): string | undefined;
  clearAccessToken(): void;
  setRefreshToken(token: string): void;
  getRefreshToken(): string | undefined;
  clearRefreshToken(): void;
}
