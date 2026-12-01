import type { RespectifyConfig } from '../../src/lib/config-schema';

/** A config whose tolerances are deliberately outside the schema, to prove it is rejected. */
export type ConfigWithRawTolerances = Omit<RespectifyConfig, 'tolerances'> & {
  tolerances: Record<string, string>;
};

/** A valid config with distinctive feedback strings, so tests can tell each outcome apart. */
export function baseConfig(): RespectifyConfig {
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
      approved: 'APPROVED',
      warning: 'WARNING',
      blocked: 'BLOCKED',
      offTopic: 'OFF_TOPIC',
      dogwhistle: 'DOGWHISTLE',
    },
  };
}
