import 'server-only';
import { db } from '@/lib/supabase/server';
/** The category that holds badge challenges. Set by supabase/migrations/20261224000100_badge_challenges.sql. */
export const CHALLENGE_CATEGORY = 'c4a11e49-0000-4000-8000-000000000001';
export type Goal = { have: number; goal: number };
/** The signed-in member's progress on each challenge, by badge id. Visitors get an empty map. */
export async function challengeGoals(): Promise<Map<string, Goal>> {
  const { data } = await (await db()).rpc('challenge_progress'); return new Map((data ?? []).map((x: any) => [x.badge_id, { have: x.have, goal: x.goal }]));
}
export const unit = (b: { goal_type?: string }) => (b.goal_type === 'categories' ? 'categories' : 'badges');
/** "7 of 10 badges". A member who is past the goal has simply reached it. */
export const goalText = (g: Goal, b: { goal_type?: string }) => `${Math.min(g.have, g.goal)} of ${g.goal} ${unit(b)}`;
/** Steps done on a badge, or progress toward the goal on a challenge. */
export function progressOf(p: any, goals: Map<string, Goal>) {
  const g = p.badge.is_challenge && goals.get(p.badge.id); if (g) return { n: Math.min(g.have, g.goal), max: g.goal, unit: unit(p.badge) };
  const r = p.badge.requirements.filter((x: any) => !x.is_optional), d = new Set(p.done.map((x: any) => x.requirement_id)); return { n: r.filter((x: any) => d.has(x.id)).length, max: r.length, unit: 'steps' };
}
