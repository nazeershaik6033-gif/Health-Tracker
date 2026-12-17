import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useApp } from '@/stores/useApp';
import { summariseRange } from '@/db/repo';
import { addDays, fromISODate, isToday, today } from '@/lib/date';
import { HAPTIC, haptic } from '@/lib/motion';
import { IconCalendar, IconChevronLeft, IconChevronRight, IconSearch, IconStreak } from './icons';

/** Monday of the week containing `iso`. */
function weekStart(iso: string): string {
  const day = fromISODate(iso).getDay(); // 0 = Sunday
  return addDays(iso, -((day + 6) % 7));
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Greeting, the week strip and the way into search and the calendar.
 *
 * Soft & playful: a big friendly name, a gradient avatar that opens
 * Settings, and a week of pill-shaped days. The selected day is a solid ink
 * pill; under each date a dot says how that day went — green inside the
 * calorie target, orange over it, nothing when nothing was logged — so the
 * week's shape reads before anything is tapped.
 */
export function TopBar({ streakDays }: { streakDays?: number }) {
  const { profile, selectedDate, setSelectedDate } = useApp();
  const start = weekStart(selectedDate);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const end = days[6];
  const summary = useLiveQuery(() => summariseRange(start, end), [start, end]);
  const target = profile?.targets.kcal || 1;
  const thisWeek = start === weekStart(today());

  const pick = (d: string) => {
    haptic(HAPTIC.tap);
    setSelectedDate(d);
  };

  const first = profile?.name?.trim().split(/\s+/)[0];
  const dateLine = fromISODate(selectedDate).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  return (
    <header className="px-4 pt-safe">
      <div className="flex items-center gap-2.5 pt-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold" style={{ color: 'var(--ink-soft)' }}>
            {greeting()} · {dateLine}
          </p>
          <h1 className="truncate text-[28px] leading-tight font-extrabold tracking-[-0.02em]">
            {first ? `Hey ${first}` : 'Welcome'} <span aria-hidden>👋</span>
          </h1>
        </div>
        <Link
          to="/find"
          aria-label="Search foods and exercises"
          className="surface-card flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-secondary transition-transform active:scale-95"
        >
          <IconSearch width={19} height={19} />
        </Link>
        <Link
          to="/calendar"
          aria-label="Calendar"
          className="surface-card flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-secondary transition-transform active:scale-95"
        >
          <IconCalendar width={19} height={19} />
        </Link>
        <Link
          to="/settings"
          aria-label="Profile and settings"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[17px] font-extrabold text-white shadow-[0_8px_18px_-6px_rgb(255_122_168/0.8)] transition-transform active:scale-95"
          style={{ background: 'linear-gradient(135deg, #ffb59e, #ff7aa8)' }}
        >
          {first ? first.charAt(0).toUpperCase() : '·'}
        </Link>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => pick(addDays(start, -7))}
            aria-label="Previous week"
            className="flex h-7 w-7 items-center justify-center rounded-full text-secondary hover:bg-[var(--surface-sunken)]"
          >
            <IconChevronLeft width={16} height={16} />
          </button>
          <span className="text-[13px] font-bold">
            {thisWeek
              ? 'This week'
              : `${fromISODate(start).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${fromISODate(end).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`}
          </span>
          <button
            type="button"
            onClick={() => pick(thisWeek ? today() : addDays(start, 7))}
            disabled={thisWeek}
            aria-label="Next week"
            className="flex h-7 w-7 items-center justify-center rounded-full text-secondary hover:bg-[var(--surface-sunken)] disabled:opacity-30"
          >
            <IconChevronRight width={16} height={16} />
          </button>
        </div>
        {streakDays !== undefined && streakDays > 0 && (
          <Link
            to="/streaks"
            className="pastel-butter flex items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-extrabold transition-transform active:scale-95"
            style={{ color: 'var(--pastel-fg)' }}
          >
            <IconStreak width={13} height={13} />
            {streakDays}-day streak
          </Link>
        )}
      </div>

      <div className="mt-2.5 grid grid-cols-7 gap-1.5">
        {days.map((d) => {
          const active = d === selectedDate;
          const future = d > today();
          const kcal = summary?.get(d)?.kcal ?? 0;
          const dot = kcal <= 0 ? undefined : kcal > target * 1.05 ? 'var(--color-accent-500)' : '#2fbf7f';
          const todayMark = isToday(d) && !active;
          return (
            <button
              key={d}
              type="button"
              disabled={future}
              onClick={() => pick(d)}
              aria-pressed={active}
              aria-label={`${fromISODate(d).toDateString()}${kcal > 0 ? `, ${Math.round(kcal)} kcal` : ''}`}
              className={`flex flex-col items-center rounded-2xl pt-2 pb-2 transition-[background-color,color,transform] duration-200 active:scale-95 disabled:opacity-35 ${
                active ? 'shadow-[0_10px_20px_-10px_rgb(27_22_48/0.6)]' : ''
              }`}
              style={
                active
                  ? { background: 'var(--nav-bg)', color: '#fff' }
                  : todayMark
                    ? { boxShadow: 'inset 0 0 0 1.5px var(--surface-border)' }
                    : undefined
              }
            >
              <span
                className="text-[10.5px] font-bold uppercase"
                style={{ color: active ? 'rgb(255 255 255 / 0.65)' : 'var(--text-muted)' }}
              >
                {fromISODate(d).toLocaleDateString(undefined, { weekday: 'narrow' })}
              </span>
              <span className={`tabular mt-0.5 text-[16px] leading-tight font-extrabold ${todayMark ? 'text-brand-600' : ''}`}>
                {fromISODate(d).getDate()}
              </span>
              <span
                aria-hidden
                className="mt-1 h-[5px] w-[5px] rounded-full"
                style={{ background: dot ?? 'transparent' }}
              />
            </button>
          );
        })}
      </div>
    </header>
  );
}
