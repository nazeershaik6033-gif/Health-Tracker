import type { CSSProperties, ReactNode } from 'react';
import { useCelebrating, type GoalId } from '@/lib/goals';

const COLORS = ['#FF6F91', '#F5B323', '#46D39A', '#8B6CF6', '#6E97FF', '#FF9A7A'];
const PIECES = 16;

/**
 * A one-shot confetti burst from the centre of its parent.
 *
 * Drop it inside a `relative` box (a progress ring) and render it while a
 * goal is being celebrated; it plays once on mount and removes nothing from
 * layout. Pure CSS, driven by per-piece custom properties, so it costs one
 * composited animation per piece and no JavaScript per frame. Reduced motion
 * collapses it to nothing through the global rule.
 */
export function Burst({ colors = COLORS, distance = 96 }: { colors?: string[]; distance?: number }) {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 z-10">
      {Array.from({ length: PIECES }, (_, i) => {
        // Evenly spread with a little jitter, alternating near and far so it
        // reads as a burst rather than a ring of dots.
        const angle = (i / PIECES) * Math.PI * 2 + (i % 3) * 0.12;
        const reach = distance * (i % 2 ? 0.78 : 1.05);
        const style = {
          '--bx': `${Math.cos(angle) * reach}px`,
          '--by': `${Math.sin(angle) * reach}px`,
          '--br': `${(i % 2 ? 1 : -1) * (120 + i * 25)}deg`,
          background: colors[i % colors.length],
          animationDelay: `${(i % 4) * 18}ms`,
        } as CSSProperties;
        return <span key={i} className="burst-piece" style={style} />;
      })}
    </span>
  );
}

/**
 * Wraps a goal's ring so it pops and bursts when the GoalWatcher celebrates
 * that goal. Renders the ring untouched the rest of the time.
 */
export function Celebrate({ goal, children }: { goal: GoalId; children: ReactNode }) {
  const on = useCelebrating(goal);
  return (
    <div className={`relative ${on ? 'animate-ring-celebrate' : ''}`}>
      {children}
      {on && <Burst />}
    </div>
  );
}
