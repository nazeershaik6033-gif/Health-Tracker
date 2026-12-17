import { useAnimateChanges } from '@/lib/useArrival';
import { useChangePulse } from '@/lib/useChangePulse';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

interface Props {
  value: number;
  /** Turns the number into the text shown, e.g. `(n) => n.toFixed(1)`. */
  format?: (n: number) => string;
  className?: string;
  /** Text for screen readers, if the digits alone don't say enough. */
  label?: string;
}

/**
 * A number whose digits roll to their new value, like an odometer.
 *
 * Used where one figure is the point of the screen (a weigh-in, a step
 * count), so a save visibly lands on the number it changed. `CountUp` stays
 * the right choice for numbers that tick through every value in between
 * (calories eaten); this only spins the digits that actually changed.
 *
 * Each digit is its own column, keyed by its place from the right, so going
 * from 9 to 10 adds a column on the left instead of re-rolling every digit.
 * The real character is rendered invisibly underneath, which keeps baseline
 * alignment and width exactly what plain text would give, and the strip of
 * 0–9 is positioned over it with a transform — compositor-only, no layout.
 *
 * Arrival snaps rather than rolls, so revisiting a screen doesn't replay it;
 * reduced motion is handled by the global rule that zeroes transitions.
 */
export function RollingNumber({ value, format, className = '', label }: Props) {
  const animate = useAnimateChanges();
  // No `key` restart here: remounting the columns would drop them straight
  // onto the new digit and skip the roll. Toggling the class is enough.
  const { pulsing } = useChangePulse(value);
  const text = format ? format(value) : String(Math.round(value));
  const chars = [...text];

  return (
    <span className={`rolling-number tabular ${pulsing ? 'animate-value-pop' : ''} ${className}`}>
      <span className="sr-only">{label ?? text}</span>
      {chars.map((ch, i) => {
        const place = chars.length - i;
        const digit = DIGITS.indexOf(ch);
        if (digit < 0) {
          return (
            <span key={`c${place}`} aria-hidden>
              {ch}
            </span>
          );
        }
        return (
          <span key={`d${place}`} className="roll-col" aria-hidden>
            <span className="invisible">{ch}</span>
            <span className="roll-window">
              <span
                className="roll-strip"
                style={{
                  transform: `translate3d(0, ${-digit * 10}%, 0)`,
                  transition: animate ? undefined : 'none',
                }}
              >
                {DIGITS.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </span>
            </span>
          </span>
        );
      })}
    </span>
  );
}
