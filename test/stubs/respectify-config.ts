/**
 * Stand-in for the integration's `virtual:@respectify/astro/config` module (see
 * vitest.config.ts). Matches the declaration in src/env.d.ts. Tests choose the config with
 * `setTestRespectifyConfig`; the export is a live binding, so code reading it sees the change.
 */
import type { RespectifyConfig } from '../../src/lib/config-schema';
import { baseConfig } from '../helpers/config-file';

let config: RespectifyConfig = baseConfig();

/** Use this config, or the base config when none is given, replacing any an earlier call set. */
export function setTestRespectifyConfig(next: RespectifyConfig = baseConfig()): void {
  config = next;
}

export { config as default };
