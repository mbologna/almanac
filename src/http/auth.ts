// The owner's secrets: one token (ALMANAC_TOKEN) gates everything but /health. Feeds get a key of
// their own, derived from it, so a feed URL stored in Google can't open the API or another feed.
import { createHmac, timingSafeEqual } from "node:crypto";

/** The key in a feed's URL: /feeds/<key>/<name>.ics. */
export function feedKey(token: string, name: string): string {
  return createHmac("sha256", token).update(`feed:${name}`).digest("base64url").slice(0, 22);
}

/** The secret that signs session cookies, derived from the token (rotating the token logs everyone out). */
export function sessionSecret(token: string): string {
  return createHmac("sha256", token).update("session").digest("hex");
}

/** Compares two strings in constant time. */
export function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** How long a wrong secret waits before its 401, so guessing is slow. */
export const FAILURE_DELAY_MS = 400;

export const SESSION_DAYS = 30;

export function pause(ms = FAILURE_DELAY_MS): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
