// Turns gathered research into a short pitch summary with Claude. Throws with the reason when it
// cannot, so the pitch can say why there is no summary.
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import type { Niche, PitchSummary } from '../../src/types.ts';
import type { ResearchResult } from './research.ts';
import { quotedIn } from './site.ts';

const MODEL = 'claude-opus-5-5';

const SummarySchema = z.object({
  headline: z.string().describe('One sentence, at most 20 words, on why joining Bilt fits this specific restaurant'),
  points: z.array(z.string().describe('One talking point, at most 28 words')).describe('Exactly three talking points'),
  caution: z.string().describe('For the rep only, never shown to the owner: one sentence, at most 25 words, on what the unhappy reviews complain about. Empty string if there are none.'),
  positioning: z.string().describe('For the rep only: one sentence, at most 30 words, on how to present Bilt beside the gift-card, loyalty, booking or ordering programmes in the facts. Empty string if the facts list none.'),
  decisionMaker: z.object({
    name: z.string().describe('The person named as owner, co-owner, founder, chef-owner, partner or manager. Empty string if nobody is named.'),
    role: z.string().describe('Their role as the source words it, e.g. "Owner" or "Chef and founder". Empty string if nobody is named.'),
    quote: z.string().describe('The words that name them and their role, copied character for character from one websiteMentions text or one review text, and containing the name. Empty string if nobody is named.'),
  }),
});

const SYSTEM = `You help a Bilt sales rep prepare for a door-to-door visit to an independent restaurant that is not yet on Bilt.
Bilt is a rewards programme whose members live nearby. A restaurant on Bilt is listed to those members, who earn points when they eat there, and it can reach them with offers.

Write a headline and three talking points the rep can show the owner. Speak to the owner as "you". Plain, concrete language.

Write the way a person talks across a counter. Round every large number as you would say it aloud: "about 115,000 followers", "nearly 18,000 homes", "over 10,000 reviews", never "115,108" or "17,816". Ratings stay exact ("4.8 stars"). One idea per point, each a single sentence of at most 25 words, and each ending on what it means for the owner rather than on a description of Bilt. No semicolons. Do not open more than one point with "Your".

Ground every statement in the facts provided. Use the restaurant's own details: what reviewers praise, its slowest hours, the number of homes within a five-minute walk, the restaurants nearby that are already on Bilt. The homes are homes, not Bilt members: never say or imply how many of them are members. Do not describe prices, fees or contract terms. Do not state or imply how many customers, visits or dollars Bilt will bring, and do not invent any number, percentage or fact that is not in the data. If the data is thin, say less.

Three facts may be used only as follows.
- firstYelpReview: when withinLastTwelveMonths is true the restaurant is probably new, so lead with being found by the people who live nearby. Otherwise never call it new.
- niche: for a tag whose onBilt is 0 while biltWithinTenMin is above 0, you may say that no restaurant on Bilt within a ten-minute walk is a restaurant of that kind. Never claim "the only" on any other ground.
- orderingAndBookingSystems: a system marked bilt "partner" is one Bilt has announced as a partner; "listed" is one Bilt names among the systems it connects to. Say no more about them than that.
- recentReviews: the newest Google reviews, over the last "days" days. Use it only when its rating differs from allTimeRating by 0.3 or more, or the count shows a steady stream; say what the numbers say and no more.
- sameCategoryWithinFiveMinuteWalk: the places of the same kind nearby, and its rank among them by number of reviews. A place marked onBilt is on Bilt already: you may name it as a neighbour of the same kind that members can already find. Never run a competitor down.
- instagram: its followers are people who chose to follow it; you may contrast that audience with being listed to Bilt members who live nearby. Never guess how many followers are local.
- press: an article that names the restaurant. Mention at most one, by publication and year, as recognition it has earned.

Separately, write "caution" for the rep alone: what the low-rated reviews complain about, so the rep is not caught off guard. Leave it empty if there are no low-rated reviews in the data.

Write "positioning" for the rep alone: how to present Bilt beside what the restaurant already uses (giftCardAndLoyaltyProgrammes, orderingAndBookingSystems). Bilt sits beside these, it does not replace them: a gift card or a loyalty scheme rewards people who already come in, and Bilt lists the restaurant to members living nearby. Leave it empty if the facts list no such programme or system.

Fill "decisionMaker" only with a person whom websiteMentions or a review names as the owner, co-owner, founder, chef-owner, partner or manager of this restaurant, so the rep can ask for them by name. The quote must be copied exactly from that one text. Never a server, bartender, host or the reviewer. If nobody is named, leave all three fields empty: the rep will ask for the manager.`;

export interface SummaryContext {
  name: string;
  category: string;
  nearestOnBilt: Array<{ name: string; category: string; walkMinutes: number; earnsPoints: boolean }>;
  /** From city records: homes in buildings within about a 5-minute walk of the door. */
  homesWithinFiveMinuteWalk?: number;
  healthGrade?: string;
  servesAlcohol?: boolean;
  /** The niches the listing names, against the restaurants on Bilt within a ten-minute walk. */
  niche?: Niche;
}

/** Whether a date (YYYY-MM-DD) falls within the twelve months before `now`. */
export function withinLastYear(day: string, now = new Date()): boolean {
  const then = Date.parse(day);
  const cutoff = new Date(now);
  cutoff.setFullYear(cutoff.getFullYear() - 1);
  return Number.isFinite(then) && then >= cutoff.getTime() && then <= now.getTime();
}

/**
 * The person to ask for, kept only when the quote naming them is found word for word in a line of
 * the restaurant's own pages or in a review that String fetched. Anything else is dropped, not shown.
 */
export function verifiedPerson(person: { name: string; role: string; quote: string }, research: Pick<ResearchResult, 'site' | 'reviews'>): PitchSummary['askFor'] | undefined {
  const name = person.name.trim();
  const role = person.role.trim();
  const quote = person.quote.replace(/\s+/g, ' ').trim();
  if (!name || !role || !quote) return undefined;
  const page = quotedIn({ name, quote }, research.site?.mentions ?? []);
  if (page) return { name, role, quote, source: 'website', url: page.url };
  return quotedIn({ name, quote }, research.reviews?.all ?? []) ? { name, role, quote, source: 'review' } : undefined;
}

let client: Anthropic | null = null;

export async function summarizeResearch(context: SummaryContext, research: ResearchResult): Promise<PitchSummary> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY is not set on the backend');
  client ??= new Anthropic();
  const facts = {
    restaurant: { ...context, niche: undefined },
    profile: research.profile && { ...research.profile, hours: undefined, phone: undefined, niche: undefined },
    niche: context.niche,
    firstYelpReview: research.firstReview && { on: research.firstReview.on, withinLastTwelveMonths: withinLastYear(research.firstReview.on) },
    busiestHour: research.busyness?.peak,
    slowestStretches: research.busyness?.quietWindows,
    reviews: research.reviews,
    orderingAndBookingSystems: research.systems,
    giftCardAndLoyaltyProgrammes: research.site?.programmes.map(({ kind, label, provider }) => ({ kind, label, provider })),
    websiteMentions: research.site?.mentions.map((m) => m.text),
    recentReviews: research.momentum && { ...research.momentum, allTimeRating: research.profile?.rating },
    sameCategoryWithinFiveMinuteWalk: research.rivals,
    instagram: research.social && { ...research.social, url: undefined },
    press: research.press?.map(({ title, source, publishedAt }) => ({ title, source, publishedAt })),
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
  const positioning = out.positioning.trim();
  const askFor = verifiedPerson(out.decisionMaker, research);
  return { headline: out.headline, points: out.points.slice(0, 3), ...(caution ? { caution } : {}), ...(positioning ? { positioning } : {}), ...(askFor ? { askFor } : {}), model: MODEL };
}
