import { z } from 'zod';
import { TOLERANCE_LEVELS } from '@respectify/client';
import type {
  FlooredModerationCategory,
  FlooredToleranceLevel,
  ModerationTolerances,
  ToleranceLevel,
} from '@respectify/client';

/** Levels a floored category accepts: standard or stricter, never permissive, relaxed or off. */
const FLOORED_TOLERANCE_LEVELS = ['standard', 'strict', 'zero_tolerance'] as const satisfies readonly FlooredToleranceLevel[];

const ToleranceLevelSchema = z.enum(TOLERANCE_LEVELS);

/** Levels looser than a floored category allows, which get the API's floor wording rather than the default error. */
const BELOW_FLOOR_TOLERANCE_LEVELS: readonly ToleranceLevel[] = ['off', 'permissive', 'relaxed'];

/** A floored category's level, rejecting "permissive", "relaxed" and "off" with the same wording the API uses. */
function flooredToleranceLevelSchema(
  category: FlooredModerationCategory,
): z.ZodEnum<{ [Level in FlooredToleranceLevel]: Level }> {
  return z.enum(FLOORED_TOLERANCE_LEVELS, {
    // Returning undefined falls through to Zod's default message for any other invalid value
    error: (issue) =>
      BELOW_FLOOR_TOLERANCE_LEVELS.includes(issue.input as ToleranceLevel)
        ? `${category} can be made stricter but not relaxed or turned off`
        : undefined,
  });
}

/**
 * Per-site tolerances: a level per comment-health item (the nine problem categories and
 * quality). Items not named are "standard". Unknown items are rejected.
 */
const ModerationTolerancesSchema = z
  .strictObject({
    threat: flooredToleranceLevelSchema('threat').optional(),
    identity_attack: flooredToleranceLevelSchema('identity_attack').optional(),
    sexual_content: flooredToleranceLevelSchema('sexual_content').optional(),
    harassment: flooredToleranceLevelSchema('harassment').optional(),
    insult: ToleranceLevelSchema.optional(),
    profanity: ToleranceLevelSchema.optional(),
    dismissive_tone: ToleranceLevelSchema.optional(),
    logical_fallacy: ToleranceLevelSchema.optional(),
    low_effort: ToleranceLevelSchema.optional(),
    quality: ToleranceLevelSchema.optional(),
  }) satisfies z.ZodType<ModerationTolerances>;

const MegacallConfigSchema = z
  .object({
    includeSpam: z.boolean().optional(),
    includeRelevance: z.boolean().optional(),
    includeCommentScore: z.boolean().optional(),
    includeDogwhistle: z.boolean().optional(),
    bannedTopics: z.array(z.string()).optional(),
    sensitiveTopics: z.array(z.string()).optional(),
    dogwhistleExamples: z.array(z.string()).optional(),
    replyToComment: z.string().optional(),
  })
  .optional();

const ClientConfigSchema = z
  .object({
    baseUrl: z.url().optional(),
    version: z.string().optional(),
    timeout: z.number().positive().optional(),
    website: z.string().optional(),
  })
  .optional();

const RespectifyConfigSchema = z.object({
  enabled: z.boolean(),
  /** @deprecated Prefer `client.baseUrl` — still accepted and mapped to the client base URL */
  apiEndpoint: z.url().optional(),
  requiresAuth: z.boolean().optional(),
  autoPublish: z
    .object({
      enabled: z.boolean(),
      minimumScore: z.number().min(0).max(1),
    })
    .optional(),
  moderation: z.object({
    blockDisrespectful: z.boolean(),
    showFeedbackToUser: z.boolean().optional(),
    allowOverride: z.boolean(),
    /** Reject comments that fail relevance / banned-topic checks (default: true when relevance is enabled) */
    blockOffTopic: z.boolean().optional(),
    /** Reject comments when dogwhistles are detected (default: true when dogwhistle is enabled) */
    blockDogwhistles: z.boolean().optional(),
  }),
  thresholds: z.object({
    autoApprove: z.number().min(0).max(1),
    warn: z.number().min(0).max(1),
    block: z.number().min(0).max(1),
  }),
  feedback: z.object({
    approved: z.string(),
    warning: z.string(),
    blocked: z.string(),
    offTopic: z.string().optional(),
    dogwhistle: z.string().optional(),
  }),
  /** Options forwarded to RespectifyClient (merged with integration `client` options) */
  client: ClientConfigSchema,
  /** Options forwarded to megacall (merged with integration `megacall` options) */
  megacall: MegacallConfigSchema,
  /** Moderation tolerances sent with every megacall (merged with integration `tolerances`) */
  tolerances: ModerationTolerancesSchema.optional(),
});

export type RespectifyConfig = z.infer<typeof RespectifyConfigSchema>;

/** Credentials are never serialized into the server bundle, and the config file is. */
const CREDENTIAL_CLIENT_KEYS = ['email', 'apiKey'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Throw a clear error for credentials in the file, which the schema would otherwise drop silently. */
function assertNoCredentials(raw: unknown): void {
  if (!isRecord(raw) || !isRecord(raw.client)) return;
  for (const key of CREDENTIAL_CLIENT_KEYS) {
    if (key in raw.client) {
      throw new Error(
        `"client.${key}" is not accepted in respectify.config.json, because the file is written into the ` +
          'server bundle. Set RESPECTIFY_EMAIL and RESPECTIFY_API_KEY instead.',
      );
    }
  }
}

/**
 * Validate the parsed contents of respectify.config.json. Runs when the integration is set
 * up, so a bad config fails the build instead of the first comment.
 * @throws Error when the config holds credentials, or a ZodError naming every invalid field
 */
export function parseRespectifyConfig(raw: unknown): RespectifyConfig {
  assertNoCredentials(raw);
  return RespectifyConfigSchema.parse(raw);
}
