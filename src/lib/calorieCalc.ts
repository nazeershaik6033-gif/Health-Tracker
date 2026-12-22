import type { ActivityLevel, Sex } from '@/types';
import { bmr, stepKcal, tdee } from './nutrition';

/**
 * The calorie calculator's maths: maintenance, paced goals, and what a daily
 * intake does to body weight over time.
 *
 * Kept pure (no store, no DB) so the screen can recompute on every keystroke
 * and the numbers can be reasoned about on their own.
 */

/**
 * Energy in a kilogram of body-weight change. 7,700 kcal/kg (3,500 kcal/lb) is
 * the textbook figure for mostly-fat tissue; real change mixes in water and
 * lean mass, which is why the screen says "about".
 */
export const KCAL_PER_KG = 7700;

/** Formula spread between individuals, shown as the maintenance range. */
export const TDEE_SPREAD = 0.1;

/**
 * Lowest daily intake the calculator will treat as reasonable without
 * supervision. Same floors `calorieTarget` uses, so the two never disagree.
 */
export function intakeFloor(sex: Sex): number {
  return sex === 'female' ? 1200 : sex === 'male' ? 1500 : 1350;
}

export interface CalcInput {
  sex: Sex;
  age: number;
  weightKg: number;
  heightCm: number;
  activity: ActivityLevel;
  /**
   * Measured maintenance (adaptive TDEE). When set, the formula is scaled so
   * it lands on this figure at today's weight, and keeps the formula's shape
   * as the weight moves.
   */
  measuredTdee?: number;
}

export function validInput(i: CalcInput): boolean {
  return i.age >= 13 && i.age <= 100 && i.weightKg >= 25 && i.weightKg <= 350 && i.heightCm >= 100 && i.heightCm <= 250;
}

export function bmrOf(i: CalcInput, weightKg = i.weightKg): number {
  return bmr(i.sex, weightKg, i.heightCm, i.age);
}

/** Maintenance calories at a given weight (today's weight by default). */
export function maintenanceOf(i: CalcInput, weightKg = i.weightKg): number {
  const formula = tdee(bmrOf(i, weightKg), i.activity);
  if (i.measuredTdee && i.measuredTdee > 0) {
    const scale = i.measuredTdee / tdee(bmrOf(i), i.activity);
    return formula * scale;
  }
  return formula;
}

/** kcal per day of deficit (negative) or surplus that moves weight this fast. */
export const dailyKcalForRate = (kgPerWeek: number) => (kgPerWeek * KCAL_PER_KG) / 7;

/** kg per week a daily balance works out to. */
export const rateForDailyKcal = (kcalPerDay: number) => (kcalPerDay * 7) / KCAL_PER_KG;

export type PaceId = 'lose_fast' | 'lose' | 'lose_mild' | 'maintain' | 'gain_mild' | 'gain';

export interface Pace {
  id: PaceId;
  label: string;
  /** Signed: negative loses. */
  kgPerWeek: number;
  emoji: string;
}

export const PACES: Pace[] = [
  { id: 'lose_fast', label: 'Fast loss', kgPerWeek: -1, emoji: '🔥' },
  { id: 'lose', label: 'Weight loss', kgPerWeek: -0.5, emoji: '📉' },
  { id: 'lose_mild', label: 'Mild loss', kgPerWeek: -0.25, emoji: '🌱' },
  { id: 'maintain', label: 'Maintain', kgPerWeek: 0, emoji: '⚖️' },
  { id: 'gain_mild', label: 'Lean gain', kgPerWeek: 0.25, emoji: '💪' },
  { id: 'gain', label: 'Weight gain', kgPerWeek: 0.5, emoji: '📈' },
];

export interface PaceResult extends Pace {
  kcal: number;
  /** Below the unsupervised floor. */
  belowFloor: boolean;
  /** Losing more than 1% of body weight a week. */
  tooFast: boolean;
}

export function paceResults(i: CalcInput): PaceResult[] {
  const maintenance = maintenanceOf(i);
  const floor = intakeFloor(i.sex);
  return PACES.map((p) => {
    const kcal = Math.round(maintenance + dailyKcalForRate(p.kgPerWeek));
    return {
      ...p,
      kcal,
      belowFloor: kcal < floor,
      tooFast: p.kgPerWeek < 0 && -p.kgPerWeek > i.weightKg * 0.01,
    };
  });
}

export interface ProjectionPoint {
  week: number;
  kg: number;
}

export interface Projection {
  points: ProjectionPoint[];
  /** Daily balance at the start: intake − maintenance. */
  dailyBalance: number;
  /** kg/week at the start. */
  startRate: number;
  endKg: number;
  /** Signed total change over the period. */
  changeKg: number;
  /**
   * The same intake treated as a fixed daily balance, the way most calculators
   * do it. Always further from the start than `endKg`, because maintenance
   * follows weight down (or up) and the gap closes.
   */
  linearChangeKg: number;
  /** Maintenance at the end weight — where intake would stop moving weight. */
  endMaintenance: number;
  /** The weight this intake settles at eventually. */
  settlesAtKg?: number;
}

/**
 * Day-by-day projection of weight on a fixed daily intake.
 *
 * Maintenance is recomputed from the new weight each day, so a deficit
 * shrinks as weight comes off — the reason progress slows on the same diet.
 */
export function projectWeight(i: CalcInput, intakeKcal: number, weeks: number): Projection {
  const days = Math.max(1, Math.round(weeks * 7));
  const start = maintenanceOf(i);
  const dailyBalance = intakeKcal - start;
  let kg = i.weightKg;
  const points: ProjectionPoint[] = [{ week: 0, kg }];
  for (let d = 1; d <= days; d++) {
    kg += (intakeKcal - maintenanceOf(i, kg)) / KCAL_PER_KG;
    if (d % 7 === 0 || d === days) points.push({ week: d / 7, kg });
  }
  return {
    points,
    dailyBalance,
    startRate: rateForDailyKcal(dailyBalance),
    endKg: kg,
    changeKg: kg - i.weightKg,
    linearChangeKg: (dailyBalance * days) / KCAL_PER_KG,
    endMaintenance: maintenanceOf(i, kg),
    settlesAtKg: settleWeight(i, intakeKcal),
  };
}

/**
 * The weight at which this intake becomes maintenance. Maintenance is linear
 * in weight (10 kcal/kg of BMR × the activity factor), so this solves exactly.
 */
export function settleWeight(i: CalcInput, intakeKcal: number): number | undefined {
  const at0 = maintenanceOf(i, 0);
  const slope = maintenanceOf(i, 1) - at0;
  if (slope <= 0) return undefined;
  const kg = (intakeKcal - at0) / slope;
  // Maintenance only moves ~10 kcal per kg of BMR, so a real deficit often
  // "settles" at a weight no one should reach. Only report a level-off point
  // inside a plausible BMI band; outside it the honest answer is "keeps going".
  const m = i.heightCm / 100;
  const bmi = kg / (m * m);
  return bmi >= 17 && bmi <= 45 ? kg : undefined;
}

export interface TargetPlan {
  /** Weeks to reach the target at this pace, accounting for slowing. */
  weeks: number;
  /** Daily intake at the start and at the end of the plan. */
  startKcal: number;
  endKcal: number;
  reachable: boolean;
}

/**
 * How long a target takes at a steady weekly pace, with intake stepped down
 * (or up) as the weight changes so the pace holds.
 */
export function planToTarget(i: CalcInput, targetKg: number, kgPerWeek: number): TargetPlan | undefined {
  const diff = targetKg - i.weightKg;
  if (!targetKg || Math.abs(diff) < 0.1) return undefined;
  if (kgPerWeek === 0 || Math.sign(kgPerWeek) !== Math.sign(diff)) {
    return { weeks: Infinity, startKcal: Math.round(maintenanceOf(i)), endKcal: Math.round(maintenanceOf(i)), reachable: false };
  }
  const weeks = diff / kgPerWeek;
  const balance = dailyKcalForRate(kgPerWeek);
  return {
    weeks,
    startKcal: Math.round(maintenanceOf(i) + balance),
    endKcal: Math.round(maintenanceOf(i, targetKg) + balance),
    reachable: true,
  };
}

/** Steps that burn this many extra kcal at this weight. */
export function stepsForKcal(kcal: number, weightKg: number): number {
  const per1000 = stepKcal(1000, weightKg);
  if (per1000 <= 0) return 0;
  return Math.round((kcal / per1000) * 1000 / 100) * 100;
}

/** Minutes of brisk walking (≈3.8 MET net of rest) that burn this many kcal. */
export function walkMinutesForKcal(kcal: number, weightKg: number): number {
  const perMin = ((3.8 - 1) * 3.5 * weightKg) / 200;
  return perMin > 0 ? Math.round(kcal / perMin) : 0;
}

/* ------------------------------ suggestions ------------------------------- */

export interface Suggestion {
  id: string;
  emoji: string;
  title: string;
  body: string;
  tone: 'brand' | 'warm' | 'amber' | 'danger';
}

/** A few common swaps, roughly what each saves. */
const SWAPS: { kcal: number; text: string }[] = [
  { kcal: 140, text: 'a can of soft drink for sparkling water' },
  { kcal: 120, text: 'a latte with whole milk for an Americano or black tea' },
  { kcal: 200, text: 'a handful of chips for a bowl of popcorn or cucumber' },
  { kcal: 250, text: 'a pastry for Greek yoghurt with berries' },
  { kcal: 90, text: 'one tablespoon of cooking oil for spray oil' },
  { kcal: 150, text: 'one roti or slice of bread at dinner for extra vegetables' },
];

/** Calorie-dense, easy additions for a surplus. */
const ADDS: { kcal: number; text: string }[] = [
  { kcal: 190, text: 'two tablespoons of peanut butter' },
  { kcal: 170, text: 'a handful (30 g) of almonds' },
  { kcal: 150, text: 'a glass of whole milk' },
  { kcal: 105, text: 'a banana' },
  { kcal: 300, text: 'a smoothie with oats, banana and milk' },
];

function pickCombo(items: { kcal: number; text: string }[], target: number): { kcal: number; text: string }[] {
  const sorted = [...items].sort((a, b) => b.kcal - a.kcal);
  const out: { kcal: number; text: string }[] = [];
  let left = target;
  for (const it of sorted) {
    if (left <= 40) break;
    if (it.kcal <= left + 60) {
      out.push(it);
      left -= it.kcal;
    }
  }
  return out.slice(0, 3);
}

/**
 * Personalised suggestions for an intake. Ordered by importance: a safety
 * warning first, then how to close the gap, then the habits that make it
 * stick.
 */
export function suggestionsFor(i: CalcInput, intakeKcal: number, targetKg?: number): Suggestion[] {
  const maintenance = maintenanceOf(i);
  const balance = intakeKcal - maintenance;
  const rate = rateForDailyKcal(balance);
  const floor = intakeFloor(i.sex);
  const out: Suggestion[] = [];
  const kg = i.weightKg;
  const r = (n: number) => Math.round(n).toLocaleString();

  if (intakeKcal < floor) {
    out.push({
      id: 'floor',
      emoji: '⚠️',
      title: `Below ${r(floor)} kcal a day`,
      body: `Intakes this low make it hard to cover protein, vitamins and minerals. Try ${r(floor)}–${r(
        Math.max(floor, maintenance - 550),
      )} kcal and add movement for the rest, or plan it with a doctor or dietitian.`,
      tone: 'danger',
    });
  } else if (rate < 0 && -rate > kg * 0.01) {
    out.push({
      id: 'too-fast',
      emoji: '🐢',
      title: 'Faster than 1% of body weight a week',
      body: `Losing ${(-rate).toFixed(2)} kg/week risks muscle loss and rebound. Around ${(kg * 0.0075).toFixed(
        2,
      )} kg/week (${r(maintenance - dailyKcalForRate(kg * 0.0075))} kcal/day) is easier to sustain.`,
      tone: 'amber',
    });
  }

  if (balance <= -50) {
    const gap = -balance;
    const half = gap / 2;
    out.push({
      id: 'split',
      emoji: '🥗',
      title: 'Split the deficit: half food, half movement',
      body: `Eat about ${r(maintenance - half)} kcal and burn ~${r(half)} more — roughly ${stepsForKcal(
        half,
        kg,
      ).toLocaleString()} extra steps or ${walkMinutesForKcal(half, kg)} min of brisk walking a day.`,
      tone: 'brand',
    });
    const swaps = pickCombo(SWAPS, Math.min(gap, 500));
    if (swaps.length) {
      out.push({
        id: 'swaps',
        emoji: '🔁',
        title: `Swaps worth ~${r(swaps.reduce((s, x) => s + x.kcal, 0))} kcal`,
        body: `Swap ${swaps.map((s) => `${s.text} (−${s.kcal})`).join('; ')}.`,
        tone: 'warm',
      });
    }
    const protein = Math.round(kg * 1.8);
    out.push({
      id: 'protein',
      emoji: '🍗',
      title: `Aim for ~${protein} g protein`,
      body: `About 1.8 g per kg keeps you full and protects muscle in a deficit. Spread it over meals — ${Math.round(
        protein / 4,
      )} g across four is easy to hit.`,
      tone: 'brand',
    });
    out.push({
      id: 'water-weight',
      emoji: '💧',
      title: 'Expect a fast first week',
      body: 'The first 1–2 kg is mostly water and stored carbohydrate, not fat. After that, judge progress by the weekly trend, not single weigh-ins.',
      tone: 'amber',
    });
  } else if (balance >= 50) {
    const adds = pickCombo(ADDS, Math.min(balance, 600));
    if (adds.length) {
      out.push({
        id: 'adds',
        emoji: '🥜',
        title: `Easy ways to add ~${r(adds.reduce((s, x) => s + x.kcal, 0))} kcal`,
        body: `Add ${adds.map((a) => `${a.text} (+${a.kcal})`).join('; ')}.`,
        tone: 'warm',
      });
    }
    out.push({
      id: 'lift',
      emoji: '🏋️',
      title: 'Pair the surplus with strength training',
      body: `Lifting 3× a week turns more of the surplus into muscle. Keep protein near ${Math.round(
        kg * 1.6,
      )} g a day.`,
      tone: 'brand',
    });
    if (rate > kg * 0.005) {
      out.push({
        id: 'gain-fast',
        emoji: '🐢',
        title: 'Gaining quickly adds mostly fat',
        body: `${rate.toFixed(2)} kg/week is brisk. ${(kg * 0.0025).toFixed(2)}–${(kg * 0.005).toFixed(
          2,
        )} kg/week keeps it leaner.`,
        tone: 'amber',
      });
    }
  } else {
    out.push({
      id: 'maintain',
      emoji: '⚖️',
      title: 'You are at maintenance',
      body: `Around ${r(maintenance)} kcal holds your weight. A 1–2 kg swing day to day is normal; act on the trend over 2–3 weeks.`,
      tone: 'brand',
    });
  }

  const steps = stepsForKcal(200, kg);
  out.push({
    id: 'steps',
    emoji: '🚶',
    title: `${steps.toLocaleString()} more steps ≈ 200 kcal`,
    body: `At ${Math.round(kg)} kg, that is about ${walkMinutesForKcal(200, kg)} min of brisk walking — or ${(
      rateForDailyKcal(200) * 4.345
    ).toFixed(1)} kg a month without eating less.`,
    tone: 'brand',
  });

  if (targetKg && Math.abs(targetKg - kg) >= 1 && balance !== 0) {
    const settle = settleWeight(i, intakeKcal);
    if (settle !== undefined) {
      const wrongWay = Math.sign(targetKg - kg) !== Math.sign(balance);
      out.push({
        id: 'settle',
        emoji: '🎯',
        title: wrongWay ? 'This intake moves you away from your target' : `This intake levels off near ${settle.toFixed(1)} kg`,
        body: wrongWay
          ? `Your target is ${targetKg.toFixed(1)} kg, but ${r(intakeKcal)} kcal is a ${
              balance > 0 ? 'surplus' : 'deficit'
            }. Pick a ${targetKg < kg ? 'loss' : 'gain'} pace above.`
          : `As weight changes, so does maintenance. ${r(intakeKcal)} kcal eventually holds you at ~${settle.toFixed(
              1,
            )} kg${
              (targetKg < kg && settle > targetKg) || (targetKg > kg && settle < targetKg)
                ? `, short of ${targetKg.toFixed(1)} kg — step intake ${targetKg < kg ? 'down' : 'up'} every few kilos`
                : ''
            }.`,
        tone: wrongWay ? 'amber' : 'brand',
      });
    }
  }

  out.push({
    id: 'sleep',
    emoji: '😴',
    title: 'Sleep 7–9 hours',
    body: 'Short sleep raises hunger hormones and can add a few hundred kcal of snacking the next day.',
    tone: 'brand',
  });

  return out;
}
