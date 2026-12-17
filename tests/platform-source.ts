import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

declare const process: { env: { SUPERSO_PLATFORM_ROOT?: string } };

// Use the matching platform checkout for integration qualification. An
// explicit path must work, even if a different checkout exists nearby.
export function platformSource(relative: string) {
  const root = process.env.SUPERSO_PLATFORM_ROOT;
  const path = resolve(root ?? resolve(__dirname, '../../..'), relative);
  return {
    path,
    skip: root === undefined && !existsSync(path)
      ? 'Standalone SDK checkout. Set SUPERSO_PLATFORM_ROOT to run against the matching backend.'
      : false,
  };
}
