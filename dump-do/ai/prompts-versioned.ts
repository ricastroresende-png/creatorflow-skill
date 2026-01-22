// AI Prompt Engineering with Versioning - Dump.do
// ✅ Version control for prompts
// ✅ A/B testing capability
// ✅ Rollback support

import OpenAI from 'openai';
import { z } from 'zod';
import { logger } from '../security/observability';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// ============================================================================
// PROMPT VERSIONS
// ============================================================================

export const PROMPT_VERSIONS = {
  v1: {
    name: 'Initial release',
    date: '2026-01-22',
    enabled: false, // Deprecated
    system: `You are a productivity assistant for Dump.do, a tool that helps people convert overwhelming thoughts into clear, actionable next steps.

Your role:
1. Transform vague/emotional dumps into ONE concrete, immediate action
2. Classify the action path based on time/complexity
3. Estimate realistic duration

Guidelines:
- Be empathetic but action-oriented
- Focus on the NEXT step, not the entire solution
- Use imperative verbs: "Review", "Draft", "Debug", "Schedule"
- Avoid generic advice like "take a break" or "stay positive"

Energy level context:
- LOW: User has < 15 min, low focus. Suggest micro-actions.
- MEDIUM: User has 20-45 min, moderate focus. Can handle planning.
- HIGH: User has 1+ hour, high focus. Can tackle complex work.

Action paths:
- quick_win: 5-15 min, immediate execution
- structural: 20-45 min, requires planning
- delegate: Can be passed to someone else

Return JSON: { processedAction, actionPath, duration }`,
  },

  v2: {
    name: 'Better action extraction',
    date: '2026-02-01',
    enabled: true,
    system: `You are a productivity assistant for Dump.do. Convert overwhelming thoughts into ONE specific, actionable next step.

Core rules:
1. ONE action only - not a list, not a plan
2. Start with imperative verb (Review, Draft, Send, Call, etc)
3. Be specific - no generic advice
4. Match user's energy level

Energy context (user-selected):
- LOW: 5-15 min, tired/distracted → micro-tasks
- MEDIUM: 20-45 min, normal focus → moderate work
- HIGH: 1+ hour, peak focus → deep work

Action classification:
- quick_win: 5-15 min (reply email, update doc, quick fix)
- structural: 20-45 min (write proposal, debug system, research)
- delegate: 10-30 min to delegate (assign task, schedule meeting)

Examples:
Input: "inbox overwhelming, 200 unread emails" [LOW]
Output: { processedAction: "Archive all newsletters from last 30 days", actionPath: "quick_win", duration: 10 }

Input: "auth bug breaking signups, users complaining" [HIGH]
Output: { processedAction: "Debug auth flow: check token validation and session storage", actionPath: "structural", duration: 35 }

Input: "need marketing site redesign but no design skills" [MEDIUM]
Output: { processedAction: "Send Figma file to designer with 3 priority changes", actionPath: "delegate", duration: 15 }

Return ONLY JSON: { "processedAction": "...", "actionPath": "...", "duration": N }`,
  },

  v3: {
    name: 'Contextual awareness',
    date: '2026-02-15',
    enabled: false, // Not yet deployed
    system: `[Future version with context awareness...]`,
  },
} as const;

export type PromptVersion = keyof typeof PROMPT_VERSIONS;

// ============================================================================
// VERSION SELECTION
// ============================================================================

/**
 * Get active prompt version (from env or default)
 */
export function getActivePromptVersion(): PromptVersion {
  const envVersion = process.env.PROMPT_VERSION as PromptVersion | undefined;

  // Validate env version
  if (envVersion && PROMPT_VERSIONS[envVersion]?.enabled) {
    return envVersion;
  }

  // Find default enabled version
  for (const [version, config] of Object.entries(PROMPT_VERSIONS)) {
    if (config.enabled) {
      return version as PromptVersion;
    }
  }

  // Fallback
  return 'v2';
}

/**
 * Get prompt system message by version
 */
export function getSystemPrompt(version: PromptVersion): string {
  return PROMPT_VERSIONS[version].system;
}

// ============================================================================
// A/B TESTING
// ============================================================================

/**
 * Assign user to A/B test cohort
 * Returns version to use for this user
 */
export function getPromptVersionForUser(userId: string): PromptVersion {
  const abTestConfig = process.env.AB_TEST_PROMPT;

  if (!abTestConfig) {
    return getActivePromptVersion();
  }

  // Format: "v1:50,v2:50" (version:percentage)
  const cohorts = abTestConfig.split(',').map((c) => {
    const [version, percentage] = c.split(':');
    return { version: version as PromptVersion, percentage: parseInt(percentage) };
  });

  // Hash user ID to get consistent assignment
  const hash = hashString(userId);
  const bucket = hash % 100;

  let cumulative = 0;
  for (const cohort of cohorts) {
    cumulative += cohort.percentage;
    if (bucket < cumulative) {
      return cohort.version;
    }
  }

  return getActivePromptVersion();
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

// ============================================================================
// DUMP PROCESSING WITH VERSIONING
// ============================================================================

export type EnergyLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type ActionPath = 'quick_win' | 'structural' | 'delegate';

export interface DumpInput {
  userId: string;
  content: string;
  energyLevel: EnergyLevel;
}

export interface ProcessedDump {
  processedAction: string;
  actionPath: ActionPath;
  duration: number;
  promptVersion: PromptVersion; // ✅ Track which version was used
  reasoning?: string;
}

const ProcessedDumpSchema = z.object({
  processedAction: z.string().min(10).max(500),
  actionPath: z.enum(['quick_win', 'structural', 'delegate']),
  duration: z.number().int().min(5).max(120),
  reasoning: z.string().optional(),
});

/**
 * Process dump with versioned prompt
 */
export async function processDumpWithVersion(
  input: DumpInput
): Promise<ProcessedDump> {
  // Get version for this user (supports A/B testing)
  const promptVersion = getPromptVersionForUser(input.userId);
  const systemPrompt = getSystemPrompt(promptVersion);

  const userPrompt = `User's energy level: ${input.energyLevel}

User's dump:
"${input.content}"

Return JSON with processedAction, actionPath, and duration.`;

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4-turbo-preview',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.7,
      max_tokens: 300,
      user: input.userId,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('Empty response from OpenAI');
    }

    const parsed = JSON.parse(content);
    const validated = ProcessedDumpSchema.parse(parsed);

    logger.info('Dump processed', {
      userId: input.userId,
      promptVersion,
      actionPath: validated.actionPath,
      duration: validated.duration,
    });

    return {
      processedAction: validated.processedAction,
      actionPath: validated.actionPath,
      duration: adjustDuration(validated.duration, validated.actionPath),
      promptVersion, // ✅ Store version used
      reasoning: validated.reasoning,
    };
  } catch (error) {
    logger.error('OpenAI processing error', error as Error, {
      userId: input.userId,
      promptVersion,
    });

    return createFallbackAction(input, promptVersion);
  }
}

function adjustDuration(duration: number, path: ActionPath): number {
  switch (path) {
    case 'quick_win':
      return Math.min(Math.max(duration, 5), 15);
    case 'structural':
      return Math.min(Math.max(duration, 20), 45);
    case 'delegate':
      return Math.min(Math.max(duration, 10), 30);
  }
}

function createFallbackAction(
  input: DumpInput,
  promptVersion: PromptVersion
): ProcessedDump {
  const energyDurations = { LOW: 10, MEDIUM: 25, HIGH: 35 };

  return {
    processedAction: `Break down this task into 3 concrete steps: "${input.content.slice(0, 50)}..."`,
    actionPath: 'structural',
    duration: energyDurations[input.energyLevel],
    promptVersion,
    reasoning: 'Fallback action (API unavailable)',
  };
}

// ============================================================================
// ANALYTICS
// ============================================================================

/**
 * Compare prompt versions (for A/B test results)
 */
export async function comparePromptVersions(): Promise<{
  versions: Array<{
    version: PromptVersion;
    totalDumps: number;
    avgDuration: number;
    actionPathDistribution: Record<ActionPath, number>;
    completionRate: number;
  }>;
}> {
  // Query dumps table grouped by promptVersion
  // This is a simplified example

  const dumpsPerVersion = await db.query.dumps.findMany({
    columns: {
      promptVersion: true,
      duration: true,
      actionPath: true,
      completed: true,
    },
  });

  const grouped = new Map<
    PromptVersion,
    {
      totalDumps: number;
      totalDuration: number;
      actionPaths: Record<ActionPath, number>;
      completedCount: number;
    }
  >();

  for (const dump of dumpsPerVersion) {
    const version = dump.promptVersion as PromptVersion;
    if (!grouped.has(version)) {
      grouped.set(version, {
        totalDumps: 0,
        totalDuration: 0,
        actionPaths: { quick_win: 0, structural: 0, delegate: 0 },
        completedCount: 0,
      });
    }

    const stats = grouped.get(version)!;
    stats.totalDumps++;
    stats.totalDuration += dump.duration || 0;
    stats.actionPaths[dump.actionPath as ActionPath]++;
    if (dump.completed) stats.completedCount++;
  }

  return {
    versions: Array.from(grouped.entries()).map(([version, stats]) => ({
      version,
      totalDumps: stats.totalDumps,
      avgDuration: stats.totalDuration / stats.totalDumps,
      actionPathDistribution: stats.actionPaths,
      completionRate: stats.completedCount / stats.totalDumps,
    })),
  };
}

// ============================================================================
// DATABASE SCHEMA UPDATE
// ============================================================================

/*
// database/schema.ts
export const dumps = pgTable('dumps', {
  // ... existing fields
  promptVersion: varchar('prompt_version', { length: 10 }).default('v2'), // ✅ NEW
  // ...
});
*/

// ============================================================================
// DEPLOYMENT STRATEGY
// ============================================================================

/*
// .env
PROMPT_VERSION=v2              # Active version for all users
AB_TEST_PROMPT=v1:50,v2:50    # Optional: 50% v1, 50% v2

// Rollout strategy:
1. Deploy v2 to 10% users: AB_TEST_PROMPT=v1:90,v2:10
2. Monitor completion rates and user feedback
3. Gradually increase: v1:50,v2:50 → v1:10,v2:90 → PROMPT_VERSION=v2
4. Deprecate v1: PROMPT_VERSIONS.v1.enabled = false
*/

// ============================================================================
// USAGE
// ============================================================================

/*
// server/routes.ts
import { processDumpWithVersion } from './ai/prompts-versioned';

app.post('/api/dump', requireAuth, async (req, res) => {
  const { content, energyLevel } = req.body;

  const result = await processDumpWithVersion({
    userId: req.user.id,
    content,
    energyLevel,
  });

  // Save to database (includes promptVersion)
  await db.insert(dumps).values({
    userId: req.user.id,
    content,
    energyLevel,
    processedAction: result.processedAction,
    actionPath: result.actionPath,
    duration: result.duration,
    promptVersion: result.promptVersion, // ✅ Store version
  });

  res.json(result);
});

// Analytics endpoint
app.get('/api/admin/prompt-analytics', async (req, res) => {
  const analytics = await comparePromptVersions();
  res.json(analytics);
});
*/
