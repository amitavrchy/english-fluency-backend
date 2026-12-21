import type { Response } from 'express';
import { setGatingHeaders, type GateSummary } from './content-gating.js';

/** A service result plus the free/locked split of the collection it came from. */
export interface GatedResult<T> {
  data: T;
  gate: GateSummary;
}

/** Sets the X-Content-* headers and returns the body. */
export function sendGated<T>(res: Response, result: GatedResult<T>): T {
  setGatingHeaders(res, result.gate);
  return result.data;
}
