import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import type { AstroIntegration } from 'astro';
import respectify from '../src/index';
import { baseConfig } from './helpers/config-file';

/**
 * respectify.config.json is read when the integration is set up, not when a comment arrives:
 * a server bundle on Cloudflare Workers has no project filesystem to read it from. The
 * validated config reaches the bundle through `virtual:@respectify/astro/config`.
 */
const CONFIG_MODULE_ID = 'virtual:@respectify/astro/config';

type SetupHook = NonNullable<AstroIntegration['hooks']['astro:config:setup']>;
type SetupOptions = Parameters<SetupHook>[0];

interface VitePluginLike {
  name: string;
  resolveId?: (id: string) => string | undefined | Promise<string | undefined>;
  load?: (id: string) => string | undefined | Promise<string | undefined>;
}

interface SetupResult {
  plugins: VitePluginLike[];
  watchedFiles: string[];
}

const projectRoots: string[] = [];

afterAll(() => {
  for (const projectRoot of projectRoots) fs.rmSync(projectRoot, { recursive: true, force: true });
});

/** A project directory holding these files, removed when the tests finish. */
function createProject(files: Record<string, string>): string {
  const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'respectify-astro-project-'));
  projectRoots.push(projectRoot);
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(projectRoot, name)), { recursive: true });
    fs.writeFileSync(path.join(projectRoot, name), content, 'utf-8');
  }
  return projectRoot;
}

/** Run the integration's setup hook in this project and return what it registered. */
async function runSetup(integration: AstroIntegration, projectRoot: string): Promise<SetupResult> {
  const result: SetupResult = { plugins: [], watchedFiles: [] };
  const hook = integration.hooks['astro:config:setup'];
  if (!hook) throw new Error('The integration has no astro:config:setup hook');
  // Only the root of the Astro config is read by the hook
  const setupOptions: Partial<Omit<SetupOptions, 'config'>> & { config: Pick<SetupOptions['config'], 'root'> } = {
    config: { root: pathToFileURL(`${projectRoot}${path.sep}`) },
    command: 'build',
    isRestart: false,
    injectRoute: () => {},
    addMiddleware: () => {},
    addWatchFile: (file) => {
      result.watchedFiles.push(typeof file === 'string' ? file : file.pathname);
    },
    updateConfig: (config) => {
      result.plugins.push(...((config.vite?.plugins ?? []) as VitePluginLike[]));
      return config as SetupOptions['config'];
    },
  };
  await hook(setupOptions as SetupOptions);
  return result;
}

/** Load the config virtual module's source the way Vite would, and return the config it exports. */
async function loadServedConfig(plugins: VitePluginLike[]): Promise<ReturnType<typeof JSON.parse>> {
  for (const plugin of plugins) {
    const resolved = await plugin.resolveId?.(CONFIG_MODULE_ID);
    if (!resolved) continue;
    const source = (await plugin.load?.(resolved)) ?? '';
    const serialized = /^export default (.*);$/s.exec(source)?.[1];
    if (serialized === undefined) throw new Error(`Unexpected config module source: ${source}`);
    return JSON.parse(serialized);
  }
  throw new Error(`No plugin serves ${CONFIG_MODULE_ID}`);
}

describe('respectify.config.json reaches the server bundle', () => {
  it('serves the config file at the project root through the config virtual module', async () => {
    const config = { ...baseConfig(), tolerances: { insult: 'relaxed' as const } };
    const projectRoot = createProject({ 'respectify.config.json': JSON.stringify(config) });

    const { plugins } = await runSetup(respectify(), projectRoot);

    expect(await loadServedConfig(plugins)).toEqual(config);
  });

  it('reads the file configPath names, relative to the project root', async () => {
    const config = { ...baseConfig(), enabled: false };
    const projectRoot = createProject({ 'config/comments.json': JSON.stringify(config) });

    const { plugins } = await runSetup(respectify({ configPath: './config/comments.json' }), projectRoot);

    expect(await loadServedConfig(plugins)).toEqual(config);
  });

  it('reads an absolute configPath as given', async () => {
    const config = { ...baseConfig(), enabled: false };
    const elsewhere = createProject({ 'comments.json': JSON.stringify(config) });
    const projectRoot = createProject({});

    const { plugins } = await runSetup(respectify({ configPath: path.join(elsewhere, 'comments.json') }), projectRoot);

    expect(await loadServedConfig(plugins)).toEqual(config);
  });

  it('watches the config file, so the dev server reloads it when it changes', async () => {
    const projectRoot = createProject({ 'respectify.config.json': JSON.stringify(baseConfig()) });

    const { watchedFiles } = await runSetup(respectify(), projectRoot);

    expect(watchedFiles).toEqual([path.join(projectRoot, 'respectify.config.json')]);
  });

  it('fails setup, naming the file, when the config file is missing', async () => {
    const projectRoot = createProject({});

    await expect(runSetup(respectify(), projectRoot)).rejects.toThrow(
      `Failed to load Respectify config from ${path.join(projectRoot, 'respectify.config.json')}`,
    );
  });

  it('fails setup when the config file does not match the schema', async () => {
    const config = { ...baseConfig(), tolerances: { threat: 'off' } };
    const projectRoot = createProject({ 'respectify.config.json': JSON.stringify(config) });

    await expect(runSetup(respectify(), projectRoot)).rejects.toThrow(
      'threat can be made stricter but not relaxed or turned off',
    );
  });
});
