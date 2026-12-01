import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { reachablePackages } from './helpers/import-graph';

/**
 * The entries a site's server bundle loads: the actions, the comments route and the
 * credentials check. Cloudflare Workers have no project filesystem, so nothing these reach
 * may import a Node builtin: what they need from disk is read by the integration at build
 * time and handed over through a virtual module.
 */
const SERVER_ENTRIES = ['./actions', './routes/comments', './credentials'];

const root = fileURLToPath(new URL('..', import.meta.url));
const exportsMap = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).exports as Record<string, string>;

function isNodeBuiltin(specifier: string): boolean {
  return specifier.startsWith('node:') || builtinModules.includes(specifier);
}

describe('server entries', () => {
  it.each(SERVER_ENTRIES)('%s never imports a Node builtin', (entry) => {
    const target = exportsMap[entry];
    expect(target, `${entry} is not exported`).toBeDefined();
    const builtins = [...reachablePackages(path.join(root, target as string))].filter(isNodeBuiltin);
    expect(builtins).toEqual([]);
  });
});
