/** How long toasts stay up. Shared by the Toast stack and the Settings choice. */

/**
 * Default life of a toast: long enough to reach for Undo, short enough not to
 * linger over the screen. Was 5 s, which left the confirmation sitting over the
 * list well after the moment had passed; 3 s is still a comfortable reach, and
 * the timer pauses while a finger or pointer is on the stack.
 */
export const DEFAULT_MS = 3000;

/** The choices Settings offers for how long a toast and its Undo stay up. */
export const UNDO_SECONDS_CHOICES = [2, 3, 5, 8] as const;

/** The user's chosen toast life in ms, falling back to {@link DEFAULT_MS}. */
export function toastLifeMs(undoSeconds: number | undefined): number {
  return typeof undoSeconds === 'number' && Number.isFinite(undoSeconds) && undoSeconds > 0
    ? undoSeconds * 1000
    : DEFAULT_MS;
}
