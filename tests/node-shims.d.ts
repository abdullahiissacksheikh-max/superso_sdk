// Minimal ambient declarations for Node's built-in test runner and assert
// module, so the tests compile without adding @types/node.
declare module 'node:test' {
  type TestFn = () => void | Promise<void>;
  export function test(name: string, fn: TestFn): Promise<void>;
  export function test(name: string, options: { skip?: boolean | string }, fn: TestFn): Promise<void>;
  export function describe(name: string, fn: () => void): void;
  export function it(name: string, fn: TestFn): Promise<void>;
  export function afterEach(fn: TestFn): void;
}

declare module 'node:assert/strict' {
  interface Assert {
    (value: unknown, message?: string): asserts value;
    ok(value: unknown, message?: string): asserts value;
    equal(actual: unknown, expected: unknown, message?: string): void;
    notEqual(actual: unknown, expected: unknown, message?: string): void;
    deepEqual(actual: unknown, expected: unknown, message?: string): void;
    rejects(block: Promise<unknown> | (() => Promise<unknown>), error?: unknown, message?: string): Promise<void>;
    throws(block: () => unknown, error?: unknown, message?: string): void;
    doesNotThrow(block: () => unknown, message?: string): void;
  }
  const assert: Assert;
  export default assert;
}

declare module 'node:fs' {
  export function existsSync(path: string): boolean;
  export function readFileSync(path: string, encoding: 'utf8'): string;
}

declare module 'node:path' {
  export function resolve(...segments: string[]): string;
}

declare const __dirname: string;

// Preserve real Node Buffer slices and Ed25519 test fixtures on clean checkouts.
// Tests must not depend on ambient @types/node in a developer's home directory.
interface NodeTestBuffer extends Uint8Array {
  toString(encoding?: 'base64url'): string;
}

declare const Buffer: {
  from(data: Uint8Array | string, encoding?: 'base64url'): NodeTestBuffer;
  alloc(size: number): NodeTestBuffer;
  concat(buffers: readonly Uint8Array[]): NodeTestBuffer;
};

declare module 'node:crypto' {
  interface PrivateTestKey { readonly type: 'private' }
  export function generateKeyPairSync(algorithm: 'ed25519'): {
    privateKey: PrivateTestKey;
    publicKey: { export(options: { format: 'jwk' }): JsonWebKey };
  };
  export function sign(algorithm: null, data: Uint8Array, key: PrivateTestKey): NodeTestBuffer;
}
