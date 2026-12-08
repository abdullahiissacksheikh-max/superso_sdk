import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { SdkModule } from '../interfaces/index.js';
import { SessionModule } from './session.js';
import { ProfileModule } from './profile.js';
import { PasswordModule } from './password.js';
import { EmailModule } from './email.js';
import { PhoneModule } from './phone.js';
import { GoogleModule } from './google.js';
import { FacebookModule } from './facebook.js';
import { UserModule } from './user.js';
import { AuthDevicesModule } from './devices.js';
import { TokensModule } from './tokens.js';
import { AuthTokens, AuthUser, LoginRequest, LoginResponse, RegisterRequest, RegisterResponse } from './types.js';

/**
 * AuthModule is the composition root for every endpoint documented in
 * docs/auth.md. It exposes the core session methods (register, login,
 * logout, refresh, me, deleteAccount) directly — mirroring the ergonomics
 * of Firebase Auth / Supabase Auth — while every provider-specific concern
 * lives in its own focused submodule:
 *
 *   superso.auth.register()              superso.auth.profile.update()
 *   superso.auth.login()                 superso.auth.password.forgot()
 *   superso.auth.logout()                superso.auth.password.reset()
 *   superso.auth.refresh()                superso.auth.email.*
 *   superso.auth.me()                    superso.auth.phone.*
 *   superso.auth.deleteAccount()         superso.auth.google.start()
 *   superso.auth.tokens.*                superso.auth.facebook.start()
 *                                        superso.auth.users.*
 *                                        superso.auth.devices.*
 *
 * Every submodule receives only the shared HttpClient — no submodule
 * builds its own headers, base URL, or Authorization logic.
 */
export class AuthModule implements SdkModule {
  private readonly session: SessionModule;

  readonly profile: ProfileModule;
  readonly password: PasswordModule;
  readonly email: EmailModule;
  readonly phone: PhoneModule;
  readonly google: GoogleModule;
  readonly facebook: FacebookModule;
  readonly users: UserModule;
  readonly devices: AuthDevicesModule;
  readonly tokens: TokensModule;

  constructor(readonly client: HttpClient) {
    this.session = new SessionModule(client);
    this.profile = new ProfileModule(client);
    this.password = new PasswordModule(client);
    this.email = new EmailModule(client);
    this.phone = new PhoneModule(client);
    this.google = new GoogleModule(client);
    this.facebook = new FacebookModule(client);
    this.users = new UserModule(client);
    this.devices = new AuthDevicesModule(client);
    this.tokens = new TokensModule(client);
  }

  /** `POST /auth/register` */
  register(body: RegisterRequest): Promise<ApiResponse<RegisterResponse>> {
    return this.session.register(body);
  }

  /** `POST /auth/login` */
  login(body: LoginRequest): Promise<ApiResponse<LoginResponse>> {
    return this.session.login(body);
  }

  /** `POST /auth/logout` */
  logout(refreshToken?: string): Promise<ApiResponse<null>> {
    return this.session.logout(refreshToken);
  }

  /** `POST /auth/refresh` */
  refresh(refreshToken?: string): Promise<ApiResponse<AuthTokens>> {
    return this.session.refresh(refreshToken);
  }

  /** `GET /auth/me` */
  me(): Promise<ApiResponse<AuthUser>> {
    return this.session.me();
  }

  /** `DELETE /auth/account` */
  deleteAccount(): Promise<ApiResponse<null>> {
    return this.session.deleteAccount();
  }
}
