const UNIT_SECONDS: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86_400, w: 604_800 };

/**
 * Parses a short duration ("30s", "15m", "12h", "7d", "2w", or plain seconds "3600") into seconds.
 * Returns null for anything else, so config validation can reject typos at boot.
 */
export function parseDurationSeconds(value: string): number | null {
  const match = /^\s*(\d+)\s*([smhdw]?)\s*$/i.exec(value);
  if (!match) return null;
  const amount = Number(match[1]);
  const seconds = amount * UNIT_SECONDS[(match[2] || 's').toLowerCase()];
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null;
}
