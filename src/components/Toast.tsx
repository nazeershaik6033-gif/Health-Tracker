import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { useApp, type ToastState } from '@/stores/useApp';
import { IconCheck, IconWarning } from './icons';

/**
 * Default life of a toast: long enough to reach for Undo, short enough not to
 * linger over the screen. Was 5 s, which left the confirmation sitting over the
 * list well after the moment had passed; 3 s is still a comfortable reach, and
 * the timer pauses while a finger or pointer is on the stack.
 */
export const DEFAULT_MS = 3000;
/** A drag past this, or a flick faster than this, dismisses. */
const SWIPE_PX = 40;
const SWIPE_VELOCITY = 400;

/** How far each older toast peeks out above the one in front of it. */
const PEEK_PX = 10;
const GAP_PX = 8;
/** A fanned-out stack folds itself back up after this long untouched. */
const COLLAPSE_MS = 2500;

/**
 * The toast stack, pinned above the bottom nav.
 *
 * Up to three at once, newest in front where the thumb is. Older ones stay
 * reachable rather than being replaced, so logging three foods in a row keeps
 * all three Undos — but they sit folded behind the newest like a deck, a
 * sliver each, so a run of logs doesn't wall off the list it is adding to.
 * Touching or hovering the stack fans it out; it folds again on its own.
 *
 * Each toast:
 * - shows a tone icon (tick, warning, error) or an emoji, so a refusal never
 *   reads like a confirmation;
 * - says what happened and where, with the numbers on a second line;
 * - runs a visible countdown bar, paused while the stack is being handled;
 * - swipes down to dismiss early.
 *
 * Errors stay until handled, because "Couldn't save" that disappears on its own
 * is worse than no message at all.
 */
export function Toast() {
  const toasts = useApp((s) => s.toasts);
  const [expanded, setExpanded] = useState(false);
  const [heights, setHeights] = useState<Record<number, number>>({});

  // Fold back up once nothing is being touched, and whenever only one is left.
  useEffect(() => {
    if (!expanded) return;
    if (toasts.length < 2) {
      setExpanded(false);
      return;
    }
    const t = setTimeout(() => setExpanded(false), COLLAPSE_MS);
    return () => clearTimeout(t);
  }, [expanded, toasts.length]);

  const onHeight = useCallback((id: number, h: number) => {
    setHeights((prev) => (prev[id] === h ? prev : { ...prev, [id]: h }));
  }, []);

  const front = toasts[toasts.length - 1];
  // Expanded, each toast sits above everything newer than it.
  const offsets: number[] = [];
  let running = 0;
  for (let i = toasts.length - 1; i >= 0; i--) {
    offsets[i] = running;
    running += (heights[toasts[i].id] ?? 64) + GAP_PX;
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+var(--safe-bottom,0px)+var(--kb-inset,0px))] z-40 flex justify-center px-4">
      <div
        className="relative w-full max-w-md"
        style={{ height: front ? (heights[front.id] ?? 64) : 0 }}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse' && toasts.length > 1) setExpanded(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setExpanded(false);
        }}
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast, i) => (
            <ToastItem
              key={toast.id}
              toast={toast}
              depth={toasts.length - 1 - i}
              expanded={expanded}
              offset={offsets[i]}
              onHeight={onHeight}
              onExpand={() => setExpanded(true)}
            />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

interface ItemProps {
  toast: ToastState;
  /** 0 for the newest, in front; 1, 2 behind it. */
  depth: number;
  expanded: boolean;
  /** Distance above the front toast when the stack is fanned out. */
  offset: number;
  onHeight: (id: number, height: number) => void;
  onExpand: () => void;
}

function ToastItem({ toast, depth, expanded, offset, onHeight, onExpand }: ItemProps) {
  const dismiss = useApp((s) => s.dismissToast);
  const ref = useRef<HTMLDivElement>(null);

  // Report the toast's height so the stack can fan out without overlaps.
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const report = () => onHeight(toast.id, node.offsetHeight);
    report();
    const observer = new ResizeObserver(report);
    observer.observe(node);
    return () => observer.disconnect();
  }, [toast.id, onHeight]);

  const folded = depth > 0 && !expanded;
  const duration = toast.duration ?? (toast.tone === 'error' ? Infinity : DEFAULT_MS);
  const timed = Number.isFinite(duration);
  const [held, setHeld] = useState(false);
  const [busy, setBusy] = useState(false);
  // A fanned-out stack is being read; nothing should leave from under it.
  const paused = held || expanded;

  // Remaining life, kept across pauses so the timer and the CSS countdown bar
  // (which pauses with `animation-play-state`) stay in step.
  const remaining = useRef(duration);
  useEffect(() => {
    if (!timed || paused) return;
    const startedAt = performance.now();
    const timer = setTimeout(() => dismiss(toast.id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (performance.now() - startedAt));
    };
  }, [timed, paused, dismiss, toast.id]);

  // Swipe down to dismiss, by hand rather than with Motion's drag: drag is
  // what pulls in Motion's heavier feature bundle, and this is all it was for.
  // The offset goes on the CSS `translate` property, which composes with the
  // `transform` Motion animates, so the two never fight over one property.
  const swipe = useRef<{ id: number; startY: number; lastY: number; lastT: number; v: number }>(null);

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    setHeld(true);
    if (folded) return;
    swipe.current = { id: e.pointerId, startY: e.clientY, lastY: e.clientY, lastT: e.timeStamp, v: 0 };
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const s = swipe.current;
    const el = ref.current;
    if (!s || !el || e.pointerId !== s.id) return;
    const dy = e.clientY - s.startY;
    const dt = e.timeStamp - s.lastT;
    if (dt > 0) s.v = ((e.clientY - s.lastY) / dt) * 1000;
    s.lastY = e.clientY;
    s.lastT = e.timeStamp;
    if (Math.abs(dy) > 6 && !el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
    el.style.transition = 'none';
    // Free downwards, stiff upwards: there is nowhere to throw it up to.
    el.style.translate = `0 ${dy > 0 ? dy : dy * 0.08}px`;
  }

  function onPointerEnd(e: ReactPointerEvent<HTMLDivElement>) {
    setHeld(false);
    const s = swipe.current;
    const el = ref.current;
    swipe.current = null;
    if (!s || !el || e.pointerId !== s.id) return;
    const dy = e.clientY - s.startY;
    if (dy > SWIPE_PX || s.v > SWIPE_VELOCITY) {
      dismiss(toast.id);
      return;
    }
    el.style.transition = 'translate 0.28s var(--ease-spring)';
    el.style.translate = '0 0';
  }

  async function act() {
    if (busy) return;
    setBusy(true);
    try {
      await toast.onAction?.();
    } finally {
      dismiss(toast.id);
    }
  }

  const tone = toast.tone ?? 'success';

  return (
    <m.div
      ref={ref}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      aria-hidden={folded || undefined}
      initial={{ opacity: 0, y: 24, scale: 0.94 }}
      animate={{
        opacity: depth > 2 ? 0 : 1,
        y: expanded ? -offset : -depth * PEEK_PX,
        scale: expanded ? 1 : 1 - depth * 0.05,
      }}
      exit={{ opacity: 0, y: 28, scale: 0.94, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 520, damping: 36, mass: 0.8 }}
      style={{ zIndex: 10 - depth, transformOrigin: 'bottom center' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClickCapture={(e) => {
        // A tap on a folded toast fans the stack out instead of pressing
        // whatever button happens to sit under the sliver.
        if (folded) {
          e.stopPropagation();
          e.preventDefault();
          onExpand();
        }
      }}
      className={`toast-surface pointer-events-auto absolute inset-x-0 bottom-0 flex touch-pan-x items-center gap-3 overflow-hidden rounded-[1.35rem] py-3 pr-3 pl-3.5 ${
        folded ? 'toast-folded cursor-pointer' : ''
      }`}
    >
      <ToastIcon tone={tone} emoji={toast.icon} />

      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[14.5px] leading-snug font-bold">{toast.message}</p>
        {toast.detail && (
          <p className="toast-detail truncate text-[12.5px] leading-snug font-medium">{toast.detail}</p>
        )}
      </div>

      {toast.actionLabel && (
        <button
          type="button"
          onClick={() => void act()}
          disabled={busy}
          className="toast-action shrink-0 rounded-xl px-3 py-2 text-[14.5px] font-extrabold transition-transform active:scale-95"
        >
          {toast.actionLabel}
        </button>
      )}

      {!toast.actionLabel && !timed && (
        <button
          type="button"
          onClick={() => dismiss(toast.id)}
          aria-label="Dismiss"
          className="toast-detail shrink-0 rounded-xl px-2.5 py-2 text-[18px] leading-none font-bold"
        >
          ×
        </button>
      )}

      {timed && (
        <span
          aria-hidden
          className="toast-countdown absolute bottom-0 left-0 h-[3px] w-full origin-left"
          style={{
            animationDuration: `${duration}ms`,
            animationPlayState: paused ? 'paused' : 'running',
          }}
        />
      )}
    </m.div>
  );
}

function ToastIcon({ tone, emoji }: { tone: NonNullable<ToastState['tone']>; emoji?: string }) {
  if (emoji) {
    return (
      <span className="toast-icon-emoji grid h-8 w-8 shrink-0 place-items-center rounded-full text-[16px]">
        {emoji}
      </span>
    );
  }
  return (
    <span className={`toast-icon-${tone} grid h-8 w-8 shrink-0 place-items-center rounded-full`}>
      {tone === 'success' ? (
        <IconCheck width={16} height={16} strokeWidth={3} className="animate-check-draw" />
      ) : tone === 'warn' ? (
        <IconWarning width={16} height={16} />
      ) : (
        <span className="text-[17px] leading-none font-black">×</span>
      )}
    </span>
  );
}
