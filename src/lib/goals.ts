import { useEffect, useState } from 'react';

/**
 * Goal celebrations: once per goal per day, never on edits.
 *
 * The {@link GoalWatcher} decides when a goal is crossed and calls
 * {@link celebrate}; a screen that draws the goal (the water ring, the step
 * ring) listens with {@link useCelebrating} and plays its burst. Kept apart so
 * the toast and buzz fire wherever the user happens to be, while the burst
 * only plays on a screen that has something to burst from.
 */
export type GoalId = 'water' | 'steps' | 'protein' | 'sleep';

/** How long a screen shows its burst. Matches `.burst-piece`. */
export const CELEBRATE_MS = 1100;

const STORAGE_PREFIX = 'healthify:celebrated:';

/** Whether this goal has already been celebrated on this date. */
export function hasCelebrated(goal: GoalId, date: string): boolean {
  try {
    return localStorage.getItem(STORAGE_PREFIX + goal) === date;
  } catch {
    return false;
  }
}

export function markCelebrated(goal: GoalId, date: string): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + goal, date);
  } catch {
    /* private mode: at worst a second celebration, not worth surfacing */
  }
}

type Listener = (goal: GoalId) => void;
const listeners = new Set<Listener>();
const lastAt = new Map<GoalId, number>();

export function celebrate(goal: GoalId): void {
  lastAt.set(goal, performance.now());
  for (const l of listeners) l(goal);
}

/**
 * True for {@link CELEBRATE_MS} after `goal` is celebrated, including when the
 * screen mounts just after it (the goal was hit from Home, then the ring
 * opened).
 */
export function useCelebrating(goal: GoalId): boolean {
  const [on, setOn] = useState(() => {
    const at = lastAt.get(goal);
    return at !== undefined && performance.now() - at < CELEBRATE_MS;
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      setOn(true);
      clearTimeout(timer);
      timer = setTimeout(() => setOn(false), CELEBRATE_MS);
    };
    if (on) start();
    const listener: Listener = (g) => {
      if (g === goal) start();
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      clearTimeout(timer);
    };
    // `on` is only read for the initial state; re-subscribing on every flip
    // would restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal]);

  return on;
}
