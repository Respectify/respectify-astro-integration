import { beforeEach, describe, expect, it } from 'vitest';
import { FLOORED_MODERATION_CATEGORIES, TOLERANCE_LEVELS } from '@respectify/client';
import { loadRespectifyConfig, resolveClientConfig, resolveTolerances } from '../src/lib/config';
import { parseRespectifyConfig } from '../src/lib/config-schema';
import type { RespectifyConfig } from '../src/lib/config-schema';
import { setTestIntegrationOptions } from './stubs/respectify-options';
import { setTestRespectifyConfig } from './stubs/respectify-config';
import { baseConfig } from './helpers/config-file';

const TUNABLE_CATEGORIES = ['insult', 'profanity', 'dismissive_tone', 'logical_fallacy', 'low_effort'] as const;

/** Validate a config holding these tolerances, as the integration does at setup. */
function loadWithTolerances(tolerances: Record<string, string>): RespectifyConfig {
  return parseRespectifyConfig({ ...baseConfig(), tolerances });
}

describe('tolerances schema', () => {
  beforeEach(() => {
    setTestIntegrationOptions({});
  });

  it.each(FLOORED_MODERATION_CATEGORIES)('rejects relaxed for the floored category %s', (category) => {
    expect(() => loadWithTolerances({ [category]: 'relaxed' })).toThrow(
      `${category} can be made stricter but not relaxed or turned off`,
    );
  });

  it.each(FLOORED_MODERATION_CATEGORIES)('rejects permissive for the floored category %s', (category) => {
    expect(() => loadWithTolerances({ [category]: 'permissive' })).toThrow(
      `${category} can be made stricter but not relaxed or turned off`,
    );
  });

  it.each(FLOORED_MODERATION_CATEGORIES)('rejects off for the floored category %s', (category) => {
    expect(() => loadWithTolerances({ [category]: 'off' })).toThrow(
      `${category} can be made stricter but not relaxed or turned off`,
    );
  });

  it.each(FLOORED_MODERATION_CATEGORIES)('accepts standard, strict and zero_tolerance for %s', (category) => {
    for (const level of ['standard', 'strict', 'zero_tolerance'] as const) {
      expect(loadWithTolerances({ [category]: level }).tolerances).toEqual({ [category]: level });
    }
  });

  it.each(TUNABLE_CATEGORIES)('accepts relaxed for the tunable category %s', (category) => {
    expect(loadWithTolerances({ [category]: 'relaxed' }).tolerances).toEqual({ [category]: 'relaxed' });
  });

  it.each(TUNABLE_CATEGORIES)('accepts permissive for the tunable category %s', (category) => {
    expect(loadWithTolerances({ [category]: 'permissive' }).tolerances).toEqual({ [category]: 'permissive' });
  });

  it('accepts permissive for quality', () => {
    expect(loadWithTolerances({ quality: 'permissive' }).tolerances).toEqual({ quality: 'permissive' });
  });

  it.each(TUNABLE_CATEGORIES)('accepts off for the tunable category %s', (category) => {
    expect(loadWithTolerances({ [category]: 'off' }).tolerances).toEqual({ [category]: 'off' });
  });

  it.each(TOLERANCE_LEVELS)('accepts %s for quality', (level) => {
    expect(loadWithTolerances({ quality: level }).tolerances).toEqual({ quality: level });
  });

  it('accepts a mix of floored and tunable categories in one config', () => {
    const tolerances = {
      threat: 'zero_tolerance',
      harassment: 'strict',
      insult: 'relaxed',
      profanity: 'off',
      low_effort: 'strict',
      quality: 'strict',
    };
    expect(loadWithTolerances(tolerances).tolerances).toEqual(tolerances);
  });

  it('rejects an unknown category', () => {
    expect(() => loadWithTolerances({ spam: 'strict' })).toThrow(/Unrecognized key/);
  });

  it('rejects an unknown level on a tunable category', () => {
    expect(() => loadWithTolerances({ insult: 'lenient' })).toThrow(/Invalid option/);
  });

  it('rejects an unknown level on a floored category with the default message, not the floor message', () => {
    let thrown: Error | undefined;
    try {
      loadWithTolerances({ threat: 'lenient' });
    } catch (error) {
      if (error instanceof Error) thrown = error;
    }

    expect(thrown?.message).toMatch(/Invalid option/);
    expect(thrown?.message).not.toMatch(/can be made stricter but not relaxed/);
  });

  it('leaves tolerances undefined when the config omits them', () => {
    expect(parseRespectifyConfig(baseConfig()).tolerances).toBeUndefined();
  });
});

describe('credentials in respectify.config.json', () => {
  it.each(['email', 'apiKey'])('rejects client.%s, since the file is written into the server bundle', (key) => {
    const config = { ...baseConfig(), client: { [key]: 'secret@example.com' } };

    expect(() => parseRespectifyConfig(config)).toThrow(
      `"client.${key}" is not accepted in respectify.config.json, because the file is written into the server bundle. ` +
        'Set RESPECTIFY_EMAIL and RESPECTIFY_API_KEY instead.',
    );
  });

  it('accepts the other client options', () => {
    const client = { baseUrl: 'https://api.example.com', timeout: 1000, version: '0.2', website: 'example.com' };

    expect(parseRespectifyConfig({ ...baseConfig(), client }).client).toEqual(client);
  });
});

describe('loadRespectifyConfig', () => {
  it('returns the config the integration wrote into the server bundle', () => {
    const config = { ...baseConfig(), enabled: false };
    setTestRespectifyConfig(config);

    expect(loadRespectifyConfig()).toBe(config);
  });
});

describe('resolveClientConfig', () => {
  beforeEach(() => {
    setTestIntegrationOptions({});
  });

  it('merges the config file under the integration options, with apiEndpoint as the base URL', () => {
    setTestIntegrationOptions({ client: { timeout: 5 } });
    const config = { ...baseConfig(), apiEndpoint: 'https://old.example.com', client: { timeout: 1, website: 'example.com' } };

    expect(resolveClientConfig(config)).toEqual({ baseUrl: 'https://old.example.com', timeout: 5, website: 'example.com' });
  });
});

describe('resolveTolerances', () => {
  beforeEach(() => {
    setTestIntegrationOptions({});
  });

  it('returns undefined when neither the config nor the integration names a category', () => {
    expect(resolveTolerances(baseConfig())).toBeUndefined();
  });

  it('returns undefined when both name an empty set of categories', () => {
    setTestIntegrationOptions({ tolerances: {} });

    expect(resolveTolerances({ ...baseConfig(), tolerances: {} })).toBeUndefined();
  });

  it('returns the config tolerances when the integration sets none', () => {
    expect(resolveTolerances({ ...baseConfig(), tolerances: { insult: 'relaxed' } })).toEqual({ insult: 'relaxed' });
  });

  it('returns the integration tolerances when the config sets none', () => {
    setTestIntegrationOptions({ tolerances: { threat: 'strict' } });

    expect(resolveTolerances(baseConfig())).toEqual({ threat: 'strict' });
  });

  it('merges per category, with the integration winning where both name the same category', () => {
    setTestIntegrationOptions({ tolerances: { threat: 'zero_tolerance', profanity: 'strict' } });
    const config = { ...baseConfig(), tolerances: { threat: 'strict', insult: 'relaxed' } as const };

    expect(resolveTolerances(config)).toEqual({ threat: 'zero_tolerance', insult: 'relaxed', profanity: 'strict' });
  });
});
