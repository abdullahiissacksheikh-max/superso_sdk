/**
 * Barrel export for the Auth module. `AuthModule` (from ./auth) is the only
 * thing the rest of the SDK needs to import — the submodule classes and
 * types are re-exported so advanced consumers can reference them directly
 * (e.g. for typing a variable, or unit-testing a submodule in isolation).
 */
export * from './auth.js';
export * from './session.js';
export * from './profile.js';
export * from './password.js';
export * from './email.js';
export * from './phone.js';
export * from './pkce.js';
export * from './google.js';
export * from './facebook.js';
export * from './user.js';
export * from './devices.js';
export * from './tokens.js';
export * from './otp.js';
export * from './types.js';
export * from './interfaces.js';
