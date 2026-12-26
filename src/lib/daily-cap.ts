// Per-account daily limits for calls that cost money or shared quota. Kept in
// memory: the app runs as one process, and a restart only resets the counts.

const DAY = 24 * 60 * 60_000;
const used = new Map<string, { day: number; count: number }>();

/** Counts one use. False once the account has reached today's limit (UTC). */
export function takeDaily(name: string, accountId: string, max: number): boolean {
  const day = Math.floor(Date.now() / DAY);
  const key = `${name}:${accountId}`;
  const row = used.get(key);
  if (!row || row.day !== day) {
    if (used.size > 10_000) for (const [k, v] of used) if (v.day !== day) used.delete(k);
    used.set(key, { day, count: 1 });
    return true;
  }
  if (row.count >= max) return false;
  row.count++;
  return true;
}
