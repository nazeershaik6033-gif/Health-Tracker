import { useEffect, useRef, useState } from 'react';
import { MOUNT_SETTLE_MS } from './motion';

/** How long a change stays highlighted. Matches `.animate-change-glow`. */
export const PULSE_MS = 1500;

/**
 * Highlights a value for a moment after the user changes it.
 *
 * Returns a counter that goes up on each change (use it as a React `key` to
 * restart a CSS animation) and whether the highlight is still running. Stays
 * quiet while the screen is arriving: the live query landing a few frames
 * after mount is not something the user did.
 */
export function useChangePulse(value: unknown): { pulsing: boolean; pulseKey: number } {
  const [pulseKey, setPulseKey] = useState(0);
  const [pulsing, setPulsing] = useState(false);
  const previous = useRef(value);
  const mountedAt = useRef(0);

  useEffect(() => {
    mountedAt.current = performance.now();
  }, []);

  useEffect(() => {
    if (Object.is(previous.current, value)) return;
    previous.current = value;
    if (!mountedAt.current || performance.now() - mountedAt.current < MOUNT_SETTLE_MS) return;
    setPulseKey((k) => k + 1);
    setPulsing(true);
    const timer = setTimeout(() => setPulsing(false), PULSE_MS);
    return () => clearTimeout(timer);
  }, [value]);

  return { pulsing, pulseKey };
}
