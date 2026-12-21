import { ForbiddenException } from '@nestjs/common';
import type { Response } from 'express';

/**
 * Freemium rule: guests and FREE learners get the first 30% of every ordered collection;
 * active PRO members (and admins) get everything.
 */
export const FREE_CONTENT_RATIO = 0.3;

export const PRO_REQUIRED = 'PRO_REQUIRED';
export const PRO_REQUIRED_MESSAGE = 'Upgrade to Pro (100 Tk/month) to unlock all content';

export interface MembershipFields {
  role?: string | null;
  membershipTier?: string | null;
  membershipExpiresAt?: Date | string | null;
}

/** How many items of a collection of `totalCount` are free (at least one when non-empty). */
export function computeFreeLimit(totalCount: number): number {
  return totalCount <= 0 ? 0 : Math.max(1, Math.ceil(totalCount * FREE_CONTENT_RATIO));
}

/** ADMIN always; otherwise PRO with an expiry in the future. */
export function isProActive(user: MembershipFields): boolean {
  if (user.role === 'ADMIN') return true;
  return (
    user.membershipTier === 'PRO' &&
    user.membershipExpiresAt != null &&
    new Date(user.membershipExpiresAt).getTime() > Date.now()
  );
}

/** Same as isProActive, but a missing user (guest) never has Pro access. */
export function hasProAccess(user?: MembershipFields | null): boolean {
  return user != null && isProActive(user);
}

/** 403 thrown when a non-Pro reader opens an item outside the free 30%. */
export function proRequired(): ForbiddenException {
  return new ForbiddenException({ code: PRO_REQUIRED, message: PRO_REQUIRED_MESSAGE });
}

/** Throws PRO_REQUIRED unless `isPro` or the item's 0-based `index` is inside the free part. */
export function assertUnlocked(isPro: boolean, index: number, total: number): void {
  if (isPro) return;
  if (index < 0 || index >= computeFreeLimit(total)) throw proRequired();
}

export interface GateSummary {
  total: number;
  freeLimit: number;
  /** True when this reader has at least one locked item in the collection. */
  requiresUpgrade: boolean;
}

export function gateSummary(isPro: boolean, total: number): GateSummary {
  const freeLimit = computeFreeLimit(total);
  return { total, freeLimit, requiresUpgrade: !isPro && total > freeLimit };
}

export const GATING_HEADERS = {
  FREE_LIMIT: 'X-Content-Free-Limit',
  TOTAL: 'X-Content-Total',
  REQUIRES_UPGRADE: 'X-Content-Requires-Upgrade',
} as const;

export function setGatingHeaders(res: Pick<Response, 'setHeader'> | undefined, summary: GateSummary): void {
  if (!res) return;
  res.setHeader(GATING_HEADERS.FREE_LIMIT, String(summary.freeLimit));
  res.setHeader(GATING_HEADERS.TOTAL, String(summary.total));
  res.setHeader(GATING_HEADERS.REQUIRES_UPGRADE, String(summary.requiresUpgrade));
}

/** Shortens a teaser text to `max` characters on a word boundary. */
export function preview(value: unknown, max = 140): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

type Doc = Record<string, unknown>;

/** Copies only the listed keys that are present (whitelist, so new editor fields never leak). */
export function pick(doc: Doc, keys: readonly string[]): Doc {
  const out: Doc = {};
  for (const key of keys) if (doc[key] !== undefined) out[key] = doc[key];
  return out;
}

/**
 * Marks every item `locked` by its position in the full ordered collection and replaces locked
 * items with a lock card (`toLockCard`). `indexOf` returns the item's 0-based global index; it
 * defaults to the array index, which is right only when `items` is the whole collection.
 */
export function gateItems<T extends object>(
  items: T[],
  options: {
    isPro: boolean;
    total: number;
    toLockCard: (item: T) => Doc;
    indexOf?: (item: T, arrayIndex: number) => number;
  },
): Doc[] {
  const freeLimit = computeFreeLimit(options.total);
  return items.map((item, i) => {
    const index = options.indexOf ? options.indexOf(item, i) : i;
    const locked = !options.isPro && (index < 0 || index >= freeLimit);
    return locked ? { ...options.toLockCard(item), locked: true } : { ...item, locked: false };
  });
}
