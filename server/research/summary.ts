// Turns gathered research into a short pitch summary with Claude. Throws with the reason when it
// cannot, so the pitch can say why there is no summary.
import Anthropic from '@anthropic-ai/sdk';
import { loadConfig } from '@anthropic-ai/sdk/core/credentials';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import type { PitchSummary } from '../../src/types.ts';
import type { ResearchResult } from './research.ts';

const MODEL = 'claude-opus-5-5';

const SummarySchema = z.object({
  headline: z.string().describe('One sentence, at most 20 words, on why joining Bilt fits this specific restaurant'),
  points: z.array(z.string().describe('One talking point, at most 28 words')).describe('Exactly three talking points'),
  caution: z.string().describe('For the rep only, never shown to the owner: one sentence, at most 25 words, on what the unhappy reviews complain about. Empty string if there are none.'),
});

const SYSTEM = `You help a Bilt sales rep prepare for a door-to-door visit to an independent restaurant that is not yet on Bilt.
Bilt is a rewards programme whose members live nearby. A restaurant on Bilt is listed to those members, who earn points when they eat there, and it can reach them with offers.

Write a headline and three talking points the rep can show the owner. Speak to the owner as "you". Plain, concrete language.

Ground every statement in the facts provided. Use the restaurant's own details: what reviewers praise, its slowest hours, its menu, the number of homes within a five-minute walk, the restaurants nearby that are already on Bilt. The homes are homes, not Bilt members: never say or imply how many of them are members. Do not describe prices, fees or contract terms. Do not state or imply how many customers, visits or dollars Bilt will bring, and do not invent any number, percentage or fact that is not in the data. If the data is thin, say less.

Separately, write "caution" for the rep alone: what the low-rated reviews complain about, so the rep is not caught off guard. Leave it empty if there are no low-rated reviews in the data.`;

export interface SummaryContext {
  name: string;
  category: string;
  nearestOnBilt: Array<{ name: string; category: string; walkMinutes: number; earnsPoints: boolean }>;
  /** From city records: homes in buildings within about a 5-minute walk of the door. */
  homesWithinFiveMinuteWalk?: number;
  healthGrade?: string;
  servesAlcohol?: boolean;
}

let client: Anthropic | null = null;

export const NO_CLAUDE_CREDENTIAL = 'Not signed in to Claude: run `ant auth login`, or set ANTHROPIC_API_KEY';

// What the Anthropic SDK will authenticate with, in its own order: an API key or token from the
// environment first, then a Claude Console sign-in made with `ant auth login`.
export async function claudeCredential(): Promise<'api key' | 'console sign-in' | null> {
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return 'api key';
  try {
    return (await loadConfig()) ? 'console sign-in' : null;
  } catch {
    return null;
  }
}

export async function summarizeResearch(context: SummaryContext, research: ResearchResult): Promise<PitchSummary> {
  if (!(await claudeCredential())) throw new Error(NO_CLAUDE_CREDENTIAL);
  client ??= new Anthropic();
  const facts = {
    restaurant: context,
    profile: research.profile && { ...research.profile, hours: undefined, phone: undefined },
    busiestHour: research.busyness?.peak,
    slowestStretches: research.busyness?.quietWindows,
    reviews: research.reviews,
    orderingAndBookingSystems: research.systems,
    menu: research.menu && { ...research.menu, sourceUrl: undefined },
  };
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: 'low', format: zodOutputFormat(SummarySchema) },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Facts gathered about the restaurant (JSON):\n${JSON.stringify(facts, null, 1)}` }],
  });
  const out = response.parsed_output;
  if (response.stop_reason === 'refusal') throw new Error('Claude declined to write this summary');
  if (!out?.headline || !out.points.length) throw new Error('Claude returned no usable summary');
  const caution = out.caution.trim();
  return { headline: out.headline, points: out.points.slice(0, 3), ...(caution ? { caution } : {}), model: MODEL };
}
