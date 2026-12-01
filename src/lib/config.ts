import config from 'virtual:@respectify/astro/config';
import type { ModerationTolerances } from '@respectify/client';
import { getIntegrationOptions } from '../runtime-config';
import type { RespectifyIntegrationClientConfig, RespectifyMegacallConfig } from '../types';
import type { RespectifyConfig } from './config-schema';

export type { RespectifyConfig };

/**
 * The site's respectify.config.json. The integration reads and validates the file at setup
 * and writes it into the server bundle as the `virtual:@respectify/astro/config` module, so
 * nothing here touches the filesystem: the bundle may run where there is none, such as
 * Cloudflare Workers.
 */
export function loadRespectifyConfig(): RespectifyConfig {
  return config;
}

/** Merge JSON + integration client options. Integration options win. */
export function resolveClientConfig(config: RespectifyConfig): RespectifyIntegrationClientConfig {
  const { client: integrationClient } = getIntegrationOptions();
  const fromJson: RespectifyIntegrationClientConfig = {
    ...(config.apiEndpoint ? { baseUrl: config.apiEndpoint } : {}),
    ...config.client,
  };
  return { ...fromJson, ...integrationClient };
}

/** Merge JSON + integration megacall options. Integration options win. */
export function resolveMegacallConfig(config: RespectifyConfig): RespectifyMegacallConfig {
  const { megacall: integrationMegacall } = getIntegrationOptions();
  return {
    includeSpam: true,
    ...config.megacall,
    ...integrationMegacall,
  };
}

/**
 * Merge JSON + integration tolerances per item. Integration options win.
 * Undefined when neither names an item, so every item is judged at "standard".
 */
export function resolveTolerances(config: RespectifyConfig): ModerationTolerances | undefined {
  const { tolerances: integrationTolerances } = getIntegrationOptions();
  const merged: ModerationTolerances = { ...config.tolerances, ...integrationTolerances };
  return Object.keys(merged).length > 0 ? merged : undefined;
}

export function getDefaultConfig(): RespectifyConfig {
  return {
    enabled: true,
    moderation: {
      blockDisrespectful: true,
      showFeedbackToUser: true,
      allowOverride: false,
    },
    thresholds: {
      autoApprove: 0.7,
      warn: 0.5,
      block: 0.3,
    },
    feedback: {
      approved: 'Thank you for your respectful comment!',
      warning: 'Your comment may contain disrespectful language. Please consider revising it.',
      blocked: 'Your comment does not meet our respectfulness standards. Please revise and try again.',
    },
  };
}
