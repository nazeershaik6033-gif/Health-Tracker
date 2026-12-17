import { useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/schema';
import { useApp } from '@/stores/useApp';
import { formatDuration } from '@/lib/date';
import { celebrate, hasCelebrated, markCelebrated, type GoalId } from '@/lib/goals';
import { haptic } from '@/lib/motion';

/** A longer, rising buzz than a plain save, so a goal feels like more than a log. */
const CELEBRATE_BUZZ = [18, 50, 18, 50, 40];

interface Progress {
  done: boolean;
  message: string;
  detail: string;
  icon: string;
}

/**
 * Watches today's goals and celebrates each one the moment it is reached.
 *
 * Mounted once at the app root rather than on the tracker screens, because
 * most goals are crossed somewhere else: protein from the Search screen,
 * water from the Home card. Only a crossing counts — below the goal on the
 * last reading, at or above it now — so opening the app on a day that
 * already met its goal stays quiet, and so does editing an old day. Each goal
 * celebrates at most once a day, even if an undo drops it back below and the
 * next log crosses again.
 *
 * Reads its own small live query rather than `useDay`, which also works out
 * the day's micronutrients: a few sums are all this needs.
 */
export function GoalWatcher() {
  const date = useApp((s) => s.todayDate);
  const profile = useApp((s) => s.profile);
  const showToast = useApp((s) => s.showToast);

  const data = useLiveQuery(async () => {
    const [meals, water, steps, sleep] = await Promise.all([
      db.meals.where('date').equals(date).toArray(),
      db.water.get(date),
      db.steps.get(date),
      db.sleep.get(date),
    ]);
    const protein = meals.reduce(
      (sum, m) => sum + m.items.reduce((s, i) => s + (i.nutrients.protein || 0), 0),
      0,
    );
    return { date, protein, water, steps, sleep };
  }, [date]);

  // Last seen state per goal, for this date. Reset when the day rolls over.
  const previous = useRef<{ date: string; done: Partial<Record<GoalId, boolean>> }>({
    date: '',
    done: {},
  });

  useEffect(() => {
    if (!data || !profile || data.date !== date) return;

    const glassMl = data.water?.glassMl ?? 250;
    const glasses = data.water?.glasses ?? 0;
    const waterGoal = data.water?.goalGlasses ?? profile.waterGoalGlasses;
    const stepCount = data.steps?.count ?? 0;
    const stepGoal = data.steps?.goal ?? profile.stepGoal;
    const proteinTarget = profile.targets.protein;
    const sleepMin = data.sleep?.durationMin ?? 0;

    const goals: Record<GoalId, Progress> = {
      water: {
        done: waterGoal > 0 && glasses >= waterGoal,
        icon: '💧',
        message: 'Water goal hit!',
        detail: `${glasses} of ${waterGoal} glasses · ${((glasses * glassMl) / 1000).toFixed(1)} L`,
      },
      steps: {
        done: stepGoal > 0 && stepCount >= stepGoal,
        icon: '👟',
        message: 'Step goal hit!',
        detail: `${stepCount.toLocaleString()} steps today`,
      },
      protein: {
        done: proteinTarget > 0 && data.protein >= proteinTarget,
        icon: '💪',
        message: 'Protein target hit!',
        detail: `${Math.round(data.protein)} g of ${Math.round(proteinTarget)} g`,
      },
      sleep: {
        done: profile.sleepGoalMin > 0 && sleepMin >= profile.sleepGoalMin,
        icon: '🌙',
        message: 'Sleep goal met',
        detail: `${formatDuration(sleepMin)} last night`,
      },
    };

    const first = previous.current.date !== date;
    const before = previous.current.done;
    for (const id of Object.keys(goals) as GoalId[]) {
      const goal = goals[id];
      const crossed = !first && before[id] === false && goal.done;
      if (crossed && !hasCelebrated(id, date)) {
        markCelebrated(id, date);
        celebrate(id);
        haptic(CELEBRATE_BUZZ);
        showToast({ icon: goal.icon, message: goal.message, detail: goal.detail, duration: 4000 });
      }
    }
    previous.current = {
      date,
      done: Object.fromEntries(
        (Object.keys(goals) as GoalId[]).map((id) => [id, goals[id].done]),
      ),
    };
  }, [data, profile, date, showToast]);

  return null;
}
