import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRespectifyConfig } from './lib/config-schema';
import type { RespectifyConfig } from './lib/config-schema';

/** A respectify.config.json that has been read and validated. */
export interface LoadedConfigFile {
  /** The absolute path the config was read from */
  path: string;
  config: RespectifyConfig;
}

/** Reads the site's respectify.config.json. */
export interface IConfigFileReader {
  /**
   * @param configPath the `configPath` integration option
   * @param root the Astro project root, which a relative `configPath` is resolved against
   * @throws Error naming the file when it is missing, is not JSON or does not match the schema
   */
  read: (configPath: string, root: URL) => LoadedConfigFile;
}

function isMissingFileError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

/**
 * Reads the config from disk. Build-time only: it runs in the integration's setup hook, never
 * in the server bundle, which may have no filesystem.
 */
export const configFileReader: IConfigFileReader = {
  read: (configPath, root) => {
    const resolvedPath = path.resolve(fileURLToPath(root), configPath);
    try {
      const raw: unknown = JSON.parse(fs.readFileSync(resolvedPath, 'utf-8'));
      return { path: resolvedPath, config: parseRespectifyConfig(raw) };
    } catch (error) {
      const hint = isMissingFileError(error) ? ' Run `npx respectify-astro init` to create it.' : '';
      throw new Error(`Failed to load Respectify config from ${resolvedPath}: ${error}${hint}`);
    }
  },
};
