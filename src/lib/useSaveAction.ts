import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '@/stores/useApp';
import { HAPTIC, haptic } from './motion';

/**
 * Where a save is, as the button that started it shows it.
 *
 * - `idle`: ready.
 * - `saving`: only reached when the write takes longer than
 *   {@link SAVING_DELAY_MS}, so a fast IndexedDB write never flickers a
 *   spinner.
 * - `saved`: the tick, for {@link SAVED_MS}, then back to idle.
 * - `error`: the write threw. The caller's input is untouched, the button
 *   shakes, and an error toast offers Retry.
 */
export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export const SAVING_DELAY_MS = 150;
export const SAVED_MS = 1200;
const ERROR_MS = 1600;

interface Options {
  /** Headline of the error toast. Defaults to "Couldn't save". */
  errorMessage?: string;
}

/** Turns a thrown storage error into something a person can act on. */
export function describeSaveError(err: unknown): string {
  // Dexie wraps the browser's error and keeps the original as `inner`; its own
  // message ("quota QuotaExceededError: quota") is not for people.
  const names = [err, (err as { inner?: unknown } | undefined)?.inner].map(
    (e) => (e as { name?: string } | undefined)?.name,
  );
  if (names.includes('QuotaExceededError')) return 'Your device storage is full';
  if (err instanceof Error && err.message && !/Error\b/.test(err.message)) return err.message;
  return 'Your entry is still in the field. Try again.';
}

/**
 * Wraps a save so it confirms itself.
 *
 * Every tracker used to `await` its write and then do nothing visible: the
 * field cleared, the button greyed out, and whether the data had landed was
 * left to the user to work out. A throw was an unhandled rejection with no
 * message at all. This gives each save the same arc: a success buzz and a
 * tick on success; a warning buzz, a shake and a Retry toast on failure.
 *
 * `run` resolves to whether the save succeeded, so the caller decides what
 * success means for its own UI (close an editor, keep the value). It ignores
 * taps while a save is already in flight, so a double tap logs once.
 */
export function useSaveAction<A extends unknown[]>(
  fn: (...args: A) => Promise<unknown>,
  options: Options = {},
) {
  const [state, setState] = useState<SaveState>('idle');
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const alive = useRef(true);
  const inFlight = useRef(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(settleTimer.current);
    };
  }, []);

  const settle = (next: SaveState, after: number) => {
    clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      if (alive.current) setState(next);
    }, after);
  };

  const runRef = useRef<(...args: A) => Promise<boolean>>(undefined);
  const run = useCallback(async (...args: A): Promise<boolean> => {
    if (inFlight.current) return false;
    inFlight.current = true;
    clearTimeout(settleTimer.current);
    const slow = setTimeout(() => {
      if (alive.current) setState('saving');
    }, SAVING_DELAY_MS);

    try {
      await fnRef.current(...args);
      clearTimeout(slow);
      haptic(HAPTIC.success);
      if (alive.current) {
        setState('saved');
        settle('idle', SAVED_MS);
      }
      return true;
    } catch (err) {
      clearTimeout(slow);
      console.error('Save failed:', err);
      haptic(HAPTIC.warn);
      if (alive.current) {
        setState('error');
        settle('idle', ERROR_MS);
      }
      useApp.getState().showToast({
        tone: 'error',
        message: optionsRef.current.errorMessage ?? "Couldn't save",
        detail: describeSaveError(err),
        actionLabel: 'Retry',
        onAction: () => void runRef.current?.(...args),
      });
      return false;
    } finally {
      inFlight.current = false;
    }
  }, []);
  runRef.current = run;

  return { state, run };
}
