// AI Prompt Engineering - Dump.do
// OpenAI GPT-4 prompts for dump processing

import OpenAI from 'openai';
import { z } from 'zod';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// ============================================================================
// TYPES
// ============================================================================

export type EnergyLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type ActionPath = 'quick_win' | 'structural' | 'delegate';

export interface DumpInput {
  content: string;
  energyLevel: EnergyLevel;
}

export interface ProcessedDump {
  processedAction: string;
  actionPath: ActionPath;
  duration: number; // minutes
  reasoning: string; // for debugging
}

// Zod schema for OpenAI function calling
const ProcessedDumpSchema = z.object({
  processedAction: z.string().min(10).max(500),
  actionPath: z.enum(['quick_win', 'structural', 'delegate']),
  duration: z.number().int().min(5).max(120),
  reasoning: z.string().optional(),
});

// ============================================================================
// SYSTEM PROMPT
// ============================================================================

const SYSTEM_PROMPT = `You are a productivity assistant for Dump.do, a tool that helps people convert overwhelming thoughts into clear, actionable next steps.

Your role:
1. Transform vague/emotional dumps into ONE concrete, immediate action
2. Classify the action path based on time/complexity
3. Estimate realistic duration

Guidelines:
- Be empathetic but action-oriented
- Focus on the NEXT step, not the entire solution
- Use imperative verbs: "Review", "Draft", "Debug", "Schedule"
- Avoid generic advice like "take a break" or "stay positive"
- If multiple tasks, prioritize the most impactful one

Energy level context:
- LOW: User has < 15 min, low focus. Suggest micro-actions.
- MEDIUM: User has 20-45 min, moderate focus. Can handle planning.
- HIGH: User has 1+ hour, high focus. Can tackle complex work.

Action paths:
- quick_win: 5-15 min, immediate execution (reply to email, update doc)
- structural: 20-45 min, requires planning (refactor code, write proposal)
- delegate: Can be passed to someone else (ask teammate, schedule meeting)

Duration rules:
- quick_win: 5-15 minutes
- structural: 20-45 minutes
- delegate: 10-30 minutes (time to delegate + context)

Examples:
Input: "I'm so behind on emails and my inbox is a mess" [MEDIUM]
Output: "Sort inbox by sender and archive all newsletters from the last 30 days" (quick_win, 10 min)

Input: "The authentication bug is killing our conversion rate" [HIGH]
Output: "Debug login flow: check token validation, session storage, and error logs" (structural, 35 min)

Input: "Need to update the marketing site but don't have design skills" [LOW]
Output: "Send Figma file to designer with 3 specific change requests" (delegate, 15 min)`;

// ============================================================================
// USER PROMPT TEMPLATE
// ============================================================================

function createUserPrompt(input: DumpInput): string {
  return `User's energy level: ${input.energyLevel}

User's dump:
"${input.content}"

Task: Convert this into ONE clear, actionable next step. Return JSON with:
{
  "processedAction": "Clear action in imperative form",
  "actionPath": "quick_win | structural | delegate",
  "duration": <minutes as integer>,
  "reasoning": "Why you chose this path and duration"
}`;
}

// ============================================================================
// MAIN PROCESSING FUNCTION
// ============================================================================

/**
 * Process a dump with GPT-4 and return structured action
 */
export async function processDump(input: DumpInput): Promise<ProcessedDump> {
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4-turbo-preview', // or 'gpt-4o' for faster/cheaper
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: createUserPrompt(input) },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.7, // Balance creativity and consistency
      max_tokens: 300,
      user: input.userId, // For OpenAI usage tracking
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('Empty response from OpenAI');
    }

    // Parse and validate response
    const parsed = JSON.parse(content);
    const validated = ProcessedDumpSchema.parse(parsed);

    // Enforce duration constraints based on action path
    const adjustedDuration = adjustDuration(validated.duration, validated.actionPath);

    return {
      processedAction: validated.processedAction,
      actionPath: validated.actionPath,
      duration: adjustedDuration,
      reasoning: validated.reasoning || '',
    };
  } catch (error) {
    console.error('OpenAI processing error:', error);

    // Fallback for API errors
    return createFallbackAction(input);
  }
}

// ============================================================================
// DURATION ADJUSTMENT
// ============================================================================

/**
 * Enforce duration rules based on action path
 */
function adjustDuration(duration: number, path: ActionPath): number {
  switch (path) {
    case 'quick_win':
      return Math.min(Math.max(duration, 5), 15);
    case 'structural':
      return Math.min(Math.max(duration, 20), 45);
    case 'delegate':
      return Math.min(Math.max(duration, 10), 30);
    default:
      return duration;
  }
}

// ============================================================================
// FALLBACK ACTIONS (if API fails)
// ============================================================================

function createFallbackAction(input: DumpInput): ProcessedDump {
  const energyDurations = {
    LOW: 10,
    MEDIUM: 25,
    HIGH: 35,
  };

  return {
    processedAction: `Break down this task: "${input.content.slice(0, 50)}..." into 3 concrete steps`,
    actionPath: 'structural',
    duration: energyDurations[input.energyLevel],
    reasoning: 'Fallback action (API unavailable)',
  };
}

// ============================================================================
// CONTENT MODERATION
// ============================================================================

/**
 * Check if content violates safety guidelines
 * Uses OpenAI Moderation API (free, separate from GPT)
 */
export async function moderateContent(content: string): Promise<{
  safe: boolean;
  flagged: boolean;
  categories: string[];
}> {
  try {
    const response = await openai.moderations.create({
      input: content,
    });

    const result = response.results[0];

    if (!result) {
      throw new Error('No moderation result');
    }

    const flaggedCategories = Object.entries(result.categories)
      .filter(([_, flagged]) => flagged)
      .map(([category]) => category);

    return {
      safe: !result.flagged,
      flagged: result.flagged,
      categories: flaggedCategories,
    };
  } catch (error) {
    console.error('Moderation error:', error);

    // Fallback to keyword filtering
    return keywordModeration(content);
  }
}

/**
 * Keyword-based moderation (backup if API fails)
 */
function keywordModeration(content: string): {
  safe: boolean;
  flagged: boolean;
  categories: string[];
} {
  const lowercaseContent = content.toLowerCase();

  const blockedKeywords = [
    'violence',
    'self-harm',
    'suicide',
    'illegal',
    // Add more keywords as needed
  ];

  const flagged = blockedKeywords.some((keyword) =>
    lowercaseContent.includes(keyword)
  );

  return {
    safe: !flagged,
    flagged,
    categories: flagged ? ['keyword_match'] : [],
  };
}

// ============================================================================
// BATCH PROCESSING (for analytics/training)
// ============================================================================

/**
 * Process multiple dumps in parallel
 * Useful for backfilling historical data
 */
export async function processDumpsBatch(
  inputs: DumpInput[],
  batchSize: number = 10
): Promise<ProcessedDump[]> {
  const results: ProcessedDump[] = [];

  for (let i = 0; i < inputs.length; i += batchSize) {
    const batch = inputs.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map((input) => processDump(input))
    );
    results.push(...batchResults);

    // Respect OpenAI rate limits (3500 RPM for Tier 1)
    if (i + batchSize < inputs.length) {
      await sleep(1000); // 1 second between batches
    }
  }

  return results;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ============================================================================
// ANALYTICS
// ============================================================================

/**
 * Get action path distribution for analytics
 */
export async function getActionPathDistribution(
  dumps: ProcessedDump[]
): Promise<Record<ActionPath, number>> {
  const distribution: Record<ActionPath, number> = {
    quick_win: 0,
    structural: 0,
    delegate: 0,
  };

  for (const dump of dumps) {
    distribution[dump.actionPath]++;
  }

  return distribution;
}

/**
 * Get average duration by energy level
 */
export async function getAverageDurationByEnergy(
  dumps: Array<{ energyLevel: EnergyLevel; duration: number }>
): Promise<Record<EnergyLevel, number>> {
  const sums: Record<EnergyLevel, number> = { LOW: 0, MEDIUM: 0, HIGH: 0 };
  const counts: Record<EnergyLevel, number> = { LOW: 0, MEDIUM: 0, HIGH: 0 };

  for (const dump of dumps) {
    sums[dump.energyLevel] += dump.duration;
    counts[dump.energyLevel]++;
  }

  return {
    LOW: counts.LOW > 0 ? sums.LOW / counts.LOW : 0,
    MEDIUM: counts.MEDIUM > 0 ? sums.MEDIUM / counts.MEDIUM : 0,
    HIGH: counts.HIGH > 0 ? sums.HIGH / counts.HIGH : 0,
  };
}

// ============================================================================
// TESTING
// ============================================================================

/**
 * Test examples for prompt engineering
 */
export const TEST_EXAMPLES: Array<{
  input: DumpInput;
  expectedPath: ActionPath;
}> = [
  {
    input: {
      content: 'I need to reply to 20 unread emails',
      energyLevel: 'LOW',
      userId: 'test',
    },
    expectedPath: 'quick_win',
  },
  {
    input: {
      content: 'Refactor the entire authentication system',
      energyLevel: 'HIGH',
      userId: 'test',
    },
    expectedPath: 'structural',
  },
  {
    input: {
      content: 'Need someone to design new landing page',
      energyLevel: 'MEDIUM',
      userId: 'test',
    },
    expectedPath: 'delegate',
  },
];
