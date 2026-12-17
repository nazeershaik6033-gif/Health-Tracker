import { useLayoutEffect, useRef } from 'react';

/**
 * Which meal rows were just logged, so the Diet screen can make them arrive.
 *
 * Food is usually added on a different screen (Search, Snap, Coach, a
 * barcode) from the one that lists it, so a row's own mount can't tell a fresh
 * log from an old one. The repo records every add here instead, at the one
 * place all of them pass through, and a row reads it when it renders.
 *
 * A row is highlighted for {@link SHOW_MS} from the first time it is seen, and
 * only if that happens within {@link UNSEEN_MS} of the add. That covers "add
 * three foods in Search, then go back to Diet", while revisiting the screen a
 * minute later doesn't replay it.
 *
 * Rows are addressed as `${mealId}:${index}`, the same position the repo just
 * wrote, because meal items have no ids of their own.
 */
const added = new Map<string, number>();
const seen = new Map<string, number>();

/** How long the highlight runs once on screen. Matches `.animate-row-new`. */
export const SHOW_MS = 2200;
/** How long an add waits to be seen before it no longer counts as new. */
const UNSEEN_MS = 60_000;

export const rowKey = (mealId: string, index: number) => `${mealId}:${index}`;

export function markAdded(mealId: string, indices: number[]): void {
  const now = Date.now();
  for (const i of indices) {
    const key = rowKey(mealId, i);
    added.set(key, now);
    seen.delete(key);
  }
}

/**
 * When the row at `key` was added, if it still counts as new; otherwise
 * undefined. Pure: safe to call while rendering. Pair with {@link markSeen}.
 *
 * Returning the time rather than a flag lets a row tell a second add at the
 * same position (an undone delete) from the first, and replay its arrival.
 */
export function justAddedAt(key: string): number | undefined {
  const at = added.get(key);
  if (at === undefined) return undefined;
  const now = Date.now();
  const firstSeen = seen.get(key);
  if (firstSeen === undefined) return now - at < UNSEEN_MS ? at : undefined;
  return now - firstSeen < SHOW_MS ? at : undefined;
}

/**
 * Plays a row's arrival when it was just added, and again if it is added a
 * second time while still on screen. Returns a ref for the row element.
 *
 * The class is applied directly and restarted with a reflow rather than
 * rendered: meal rows are keyed by position, so an undone delete lands on a
 * component that may still carry the class from a moment ago, and an
 * unchanged class would not replay.
 */
export function useRowArrival<T extends HTMLElement>(key: string) {
  const ref = useRef<T>(null);
  const addedAt = justAddedAt(key);
  useLayoutEffect(() => {
    const el = ref.current;
    if (addedAt === undefined || !el) return;
    markSeen(key);
    el.classList.remove('animate-row-new');
    void el.offsetWidth;
    el.classList.add('animate-row-new');
  }, [addedAt, key]);
  return ref;
}

/** Records the first time a fresh row reached the screen. Idempotent. */
export function markSeen(key: string): void {
  if (added.has(key) && !seen.has(key)) seen.set(key, Date.now());
}
