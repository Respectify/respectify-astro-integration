import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { reachablePackages } from './helpers/import-graph';

/**
 * A runtime module (`respectify({ runtime })`) is bundled into the server. Adapters such as
 * Vercel bundle dependencies into the function, so anything a runtime module imports must not
 * reach Astro itself: `astro/config` pulls in Astro's compiler and the build fails. These are
 * the entries a runtime module imports.
 */
const RUNTIME_ENTRIES = ['./runtime', './postgres', './sqlite'];

const root = fileURLToPath(new URL('..', import.meta.url));
const exportsMap = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).exports as Record<string, string>;

describe('runtime entries', () => {
  it('exports @respectify/astro/runtime', () => {
    expect(exportsMap['./runtime']).toBeDefined();
  });

  it.each(RUNTIME_ENTRIES)('%s never imports Astro', (entry) => {
    const target = exportsMap[entry];
    expect(target, `${entry} is not exported`).toBeDefined();
    const astroImports = [...reachablePackages(path.join(root, target as string))].filter((specifier) => specifier === 'astro' || specifier.startsWith('astro/') || specifier.startsWith('astro:'));
    expect(astroImports).toEqual([]);
  });

  it('defineRespectifyRuntime from /runtime returns the runtime it is given', async () => {
    const target = exportsMap['./runtime'];
    expect(target).toBeDefined();
    const runtimeEntry = (await import(path.join(root, target as string))) as typeof import('../src/define-runtime');
    const runtime = { store: { findById: async () => undefined, listApproved: async () => [], create: async () => Promise.reject(new Error('unused')), delete: async () => false } };
    expect(runtimeEntry.defineRespectifyRuntime(runtime)).toBe(runtime);
  });
});
