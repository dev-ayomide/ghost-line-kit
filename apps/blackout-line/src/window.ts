// Sliding window counter for rate caps (per-person hourly check-ins, daily invitations). Pure.

/**
 * Drops times at or before `now - windowMs`. When fewer than `max` remain, the call is
 * allowed and `now` is added. Otherwise nothing is added.
 */
export function slide(
  times: readonly number[],
  now: number,
  windowMs: number,
  max: number,
): { allowed: boolean; times: number[] } {
  const kept = times.filter((t) => t > now - windowMs);
  if (kept.length < max) return { allowed: true, times: [...kept, now] };
  return { allowed: false, times: kept };
}
