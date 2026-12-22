import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/stores/useApp';
import { useWeightHistory, useHistory } from '@/stores/useDay';
import { saveProfile } from '@/db/repo';
import { ACTIVITY_FACTOR, CM_PER_IN, displayToKg, kgToDisplay, macroTargets, weightUnit } from '@/lib/nutrition';
import { useEnergy } from '@/lib/energy';
import { addDays, fromISODate, today } from '@/lib/date';
import {
  KCAL_PER_KG,
  PACES,
  TDEE_SPREAD,
  bmrOf,
  intakeFloor,
  maintenanceOf,
  paceResults,
  planToTarget,
  projectWeight,
  suggestionsFor,
  validInput,
  type CalcInput,
  type PaceId,
} from '@/lib/calorieCalc';
import { Card, Chip, Field, PageHeader, SaveButton, SectionTitle } from '@/components/ui';
import { RollingNumber } from '@/components/RollingNumber';
import { TrendChart } from '@/components/TrendChart';
import { IconFlame, IconInfo } from '@/components/icons';
import { useSaveAction } from '@/lib/useSaveAction';
import type { ActivityLevel, Goal, Profile, Sex } from '@/types';

const ACTIVITIES: { id: ActivityLevel; label: string; hint: string }[] = [
  { id: 'sedentary', label: 'Sedentary', hint: 'Desk job, little exercise' },
  { id: 'light', label: 'Light', hint: '1–3 workouts a week' },
  { id: 'moderate', label: 'Moderate', hint: '3–5 workouts a week' },
  { id: 'active', label: 'Active', hint: '6–7 workouts a week' },
  { id: 'very_active', label: 'Very active', hint: 'Physical job + training' },
];

const WEEK_CHOICES = [4, 8, 12, 26, 52];

function defaultPace(goal: Goal | undefined): PaceId {
  if (goal === 'lose') return 'lose';
  if (goal === 'gain') return 'gain_mild';
  return 'maintain';
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Calorie calculator: maintenance (Mifflin-St Jeor × activity), paced goals,
 * and how much weight a daily intake loses or gains over time.
 *
 * Prefilled from the profile and latest weigh-in, but every field is a free
 * "what if" — nothing is saved until "Use as my daily target".
 */
export default function CalorieCalculator() {
  const { profile, refreshProfile, showToast } = useApp();
  const energy = useEnergy();
  const units = profile?.units ?? 'metric';
  const wUnit = weightUnit(units);

  const weights = useWeightHistory(120);
  const latestKg = weights?.length ? weights[weights.length - 1].kg : profile?.startWeightKg;
  const history = useHistory(14);

  // ---------------------------------------------------------------- inputs
  const [sex, setSex] = useState<Sex>(profile?.sex === 'male' ? 'male' : profile?.sex === 'female' ? 'female' : 'other');
  const [age, setAge] = useState(String(profile ? Math.max(13, new Date().getFullYear() - profile.birthYear) : 30));
  const [weightStr, setWeightStr] = useState(latestKg ? String(round1(kgToDisplay(latestKg, units))) : '');
  const [weightTouched, setWeightTouched] = useState(false);
  const heightCm0 = profile?.heightCm ?? 170;
  const [heightCm, setHeightCm] = useState(String(Math.round(heightCm0)));
  const [heightFt, setHeightFt] = useState(String(Math.floor(heightCm0 / CM_PER_IN / 12)));
  const [heightIn, setHeightIn] = useState(String(Math.round((heightCm0 / CM_PER_IN) % 12)));
  const [activity, setActivity] = useState<ActivityLevel>(profile?.activity ?? 'light');
  const [useMeasured, setUseMeasured] = useState(Boolean(profile?.adaptiveTdee));

  // The weigh-in history loads a beat after the screen; adopt it unless the
  // field has already been edited.
  useEffect(() => {
    if (!weightTouched && latestKg) setWeightStr(String(round1(kgToDisplay(latestKg, units))));
  }, [latestKg, units, weightTouched]);

  const [paceId, setPaceId] = useState<PaceId>(defaultPace(profile?.goal));
  /** Typed intake in display units; empty means "follow the selected pace". */
  const [intakeStr, setIntakeStr] = useState('');
  const [weeks, setWeeks] = useState(12);
  const [targetStr, setTargetStr] = useState(
    profile?.targetWeightKg ? String(round1(kgToDisplay(profile.targetWeightKg, units))) : '',
  );

  const weightKg = displayToKg(Number(weightStr) || 0, units);
  const heightValue =
    units === 'imperial'
      ? ((Number(heightFt) || 0) * 12 + (Number(heightIn) || 0)) * CM_PER_IN
      : Number(heightCm) || 0;
  const targetKg = Number(targetStr) > 0 ? displayToKg(Number(targetStr), units) : undefined;

  const input: CalcInput = {
    sex,
    age: Number(age) || 0,
    weightKg,
    heightCm: heightValue,
    activity,
    measuredTdee: useMeasured ? profile?.adaptiveTdee : undefined,
  };
  const valid = validInput(input);

  // --------------------------------------------------------------- results
  const maintenance = valid ? maintenanceOf(input) : 0;
  const bmrValue = valid ? bmrOf(input) : 0;
  const paces = useMemo(() => (valid ? paceResults(input) : []), [valid, sex, input.age, weightKg, heightValue, activity, useMeasured]); // eslint-disable-line react-hooks/exhaustive-deps
  const pace = paces.find((p) => p.id === paceId);
  const typedKcal = intakeStr ? energy.toKcal(Number(intakeStr) || 0) : undefined;
  const intakeKcal = typedKcal ?? pace?.kcal ?? Math.round(maintenance);

  const projection = useMemo(
    () => (valid && intakeKcal > 0 ? projectWeight(input, intakeKcal, weeks) : undefined),
    [valid, sex, input.age, weightKg, heightValue, activity, useMeasured, intakeKcal, weeks], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const plan = valid && targetKg && pace ? planToTarget(input, targetKg, pace.kgPerWeek) : undefined;
  const suggestions = useMemo(
    () => (valid && intakeKcal > 0 ? suggestionsFor(input, intakeKcal, targetKg) : []),
    [valid, sex, input.age, weightKg, heightValue, activity, useMeasured, intakeKcal, targetKg], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // The last two weeks as eaten, for "what does my real intake do?".
  const logged = history?.filter((d) => d.logged && d.kcal > 0) ?? [];
  const avgIntake = logged.length >= 3 ? Math.round(logged.reduce((s, d) => s + d.kcal, 0) / logged.length) : undefined;

  const kgFmt = (kg: number) => `${Math.abs(kgToDisplay(kg, units)).toFixed(1)} ${wUnit}`;
  const rateFmt = (kgPerWeek: number) =>
    kgPerWeek === 0 ? 'hold weight' : `${kgPerWeek < 0 ? '−' : '+'}${Math.abs(kgToDisplay(kgPerWeek, units)).toFixed(2)} ${wUnit}/wk`;

  // ----------------------------------------------------- apply as target
  const applySave = useSaveAction(
    async (kcal: number) => {
      if (!profile) return;
      const previous: Pick<Profile, 'targets' | 'targetsManual' | 'goal'> = {
        targets: profile.targets,
        targetsManual: profile.targetsManual,
        goal: profile.goal,
      };
      const balance = kcal - maintenance;
      const goal: Goal = balance <= -100 ? 'lose' : balance >= 100 ? 'gain' : 'maintain';
      await saveProfile({ targets: macroTargets(kcal, weightKg, goal), targetsManual: true, goal });
      await refreshProfile();
      showToast({
        message: 'Daily calorie target updated',
        detail: `${energy.fmt(kcal)} · was ${energy.fmt(previous.targets.kcal)}`,
        actionLabel: 'Undo',
        onAction: async () => {
          await saveProfile(previous);
          await refreshProfile();
        },
      });
    },
    { errorMessage: "Couldn't update your target" },
  );

  const isCurrentTarget = profile ? Math.round(profile.targets.kcal) === Math.round(intakeKcal) : false;
  const floor = intakeFloor(sex);
  const balance = projection?.dailyBalance ?? 0;
  const balanceTone = Math.abs(balance) < 50 ? 'text-secondary' : balance < 0 ? 'text-brand-600' : 'accent-rule-fg';

  return (
    <div className="pb-6">
      <PageHeader title="Calorie calculator" subtitle="Maintenance, goals and weight change" back={-1} />

      <div className="space-y-3 px-4 pt-3">
        {/* ------------------------------------------------ hero result */}
        <div className="pastel pastel-peach p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="pastel-sub text-[12.5px] font-semibold">Maintenance (TDEE)</p>
              <p className="mt-1 text-[44px] leading-none font-extrabold tracking-tight">
                {valid ? <RollingNumber value={Math.round(energy.value(maintenance))} format={(n) => Math.round(n).toLocaleString()} /> : '—'}
              </p>
              <p className="pastel-sub mt-1 text-[13px] font-medium">{energy.label} per day to hold your weight</p>
            </div>
            <span className="pastel-chip grid h-11 w-11 shrink-0 place-items-center rounded-2xl">
              <IconFlame width={22} height={22} />
            </span>
          </div>
          {valid && (
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <HeroStat label="BMR" value={energy.num(bmrValue)} hint="at rest" />
              <HeroStat label="Activity" value={`×${(maintenance / bmrValue).toFixed(2)}`} hint={useMeasured ? 'measured' : 'factor'} />
              <HeroStat
                label="Range"
                value={`${energy.num(maintenance * (1 - TDEE_SPREAD))}–${energy.num(maintenance * (1 + TDEE_SPREAD))}`}
                hint="±10%"
                small
              />
            </div>
          )}
        </div>

        {/* ------------------------------------------------------ inputs */}
        <Card className="space-y-3.5">
          <SectionTitle>About you</SectionTitle>
          <div className="surface-sunken flex gap-1 rounded-xl p-1" role="group" aria-label="Sex">
            {(['female', 'male', 'other'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSex(s)}
                aria-pressed={sex === s}
                className={`flex-1 rounded-lg py-2 text-[14px] font-semibold capitalize transition-colors ${
                  sex === s ? 'bg-[var(--surface-card)] shadow-sm' : 'text-secondary'
                }`}
              >
                {s === 'other' ? 'Other' : s}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Age" value={age} onChange={(e) => setAge(e.target.value)} inputMode="numeric" suffix="yrs" />
            <Field
              label="Weight"
              value={weightStr}
              onChange={(e) => {
                setWeightTouched(true);
                setWeightStr(e.target.value);
              }}
              inputMode="decimal"
              suffix={wUnit}
            />
          </div>
          {units === 'imperial' ? (
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Height" value={heightFt} onChange={(e) => setHeightFt(e.target.value)} inputMode="numeric" suffix="ft" />
              <Field label="&nbsp;" value={heightIn} onChange={(e) => setHeightIn(e.target.value)} inputMode="numeric" suffix="in" />
            </div>
          ) : (
            <Field label="Height" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} inputMode="numeric" suffix="cm" />
          )}

          <div>
            <span className="mb-1.5 block text-[13px] font-medium text-secondary">Activity</span>
            <div className="space-y-1.5" role="radiogroup" aria-label="Activity level">
              {ACTIVITIES.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  aria-checked={activity === a.id}
                  onClick={() => setActivity(a.id)}
                  className={`hairline flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                    activity === a.id ? 'border-brand-500 tint-soft tint-brand' : 'hover:surface-sunken'
                  }`}
                >
                  <span
                    className={`grid h-4.5 w-4.5 shrink-0 place-items-center rounded-full border-2 ${
                      activity === a.id ? 'border-brand-500' : 'border-[var(--surface-border)]'
                    }`}
                  >
                    {activity === a.id && <span className="h-2 w-2 rounded-full bg-brand-500" />}
                  </span>
                  <span className="flex-1">
                    <span className="block text-[14px] font-semibold">{a.label}</span>
                    <span className="block text-[12px] text-secondary">{a.hint}</span>
                  </span>
                  <span className="tabular text-[12px] text-muted">×{ACTIVITY_FACTOR[a.id]}</span>
                </button>
              ))}
            </div>
          </div>

          {profile?.adaptiveTdee && (
            <label className="flex items-center justify-between gap-3 pt-1">
              <span>
                <span className="block text-[14px] font-semibold">Use my measured maintenance</span>
                <span className="block text-[12px] text-secondary">
                  {energy.fmt(profile.adaptiveTdee)} from your own logs and weigh-ins
                </span>
              </span>
              <input
                type="checkbox"
                checked={useMeasured}
                onChange={(e) => setUseMeasured(e.target.checked)}
                className="h-5 w-5 accent-[var(--color-brand-500)]"
              />
            </label>
          )}

          {!valid && (
            <p className="text-[12.5px] text-red-600">Enter an age of 13–100, a weight and a height to see your numbers.</p>
          )}
        </Card>

        {valid && (
          <>
            {/* ------------------------------------------------ paces */}
            <Card padded={false} className="overflow-hidden">
              <div className="px-4 pt-4">
                <SectionTitle>Calories for your goal</SectionTitle>
              </div>
              <div role="radiogroup" aria-label="Goal pace">
                {paces.map((p) => {
                  const active = !intakeStr && p.id === paceId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setPaceId(p.id);
                        setIntakeStr('');
                      }}
                      className={`flex w-full items-center gap-3 border-t border-[var(--surface-border)] px-4 py-3 text-left transition-colors ${
                        active ? 'tint-soft tint-brand' : 'hover:surface-sunken'
                      }`}
                    >
                      <span className="text-[20px] leading-none" aria-hidden>
                        {p.emoji}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-[14.5px] font-semibold">
                          {p.label}
                          {(p.belowFloor || p.tooFast) && (
                            <span className="tint-soft tint-amber rounded-full px-1.5 py-0.5 text-[10.5px] font-bold">
                              {p.belowFloor ? 'Too low' : 'Aggressive'}
                            </span>
                          )}
                        </span>
                        <span className="block text-[12px] text-secondary">{rateFmt(p.kgPerWeek)}</span>
                      </span>
                      <span className="text-right">
                        <span className="tabular block text-[17px] font-extrabold">{energy.num(p.kcal)}</span>
                        <span className="block text-[11px] text-muted">
                          {p.kcal === Math.round(maintenance)
                            ? `${energy.label}/day`
                            : `${p.kcal > maintenance ? '+' : '−'}${energy.num(Math.abs(p.kcal - maintenance))} ${energy.label}`}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>

            {/* ----------------------------------------- weight change */}
            <Card className="space-y-3.5">
              <SectionTitle>What will these calories do?</SectionTitle>
              <Field
                label="Daily intake"
                value={intakeStr}
                placeholder={energy.num(intakeKcal)}
                onChange={(e) => setIntakeStr(e.target.value.replace(/[^\d.]/g, ''))}
                inputMode="numeric"
                suffix={energy.label}
                hint={intakeStr ? 'Your own number' : `From “${pace?.label ?? 'Maintain'}” — type to try any intake`}
              />
              <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
                {avgIntake !== undefined && (
                  <Chip
                    active={typedKcal !== undefined && Math.round(typedKcal) === avgIntake}
                    onClick={() => setIntakeStr(String(Math.round(energy.value(avgIntake))))}
                  >
                    My 14-day avg · {energy.num(avgIntake)}
                  </Chip>
                )}
                {profile && (
                  <Chip
                    active={typedKcal !== undefined && Math.round(typedKcal) === Math.round(profile.targets.kcal)}
                    onClick={() => setIntakeStr(String(Math.round(energy.value(profile.targets.kcal))))}
                  >
                    My target · {energy.num(profile.targets.kcal)}
                  </Chip>
                )}
                {[-500, -250, 250, 500].map((d) => (
                  <Chip key={d} onClick={() => setIntakeStr(String(Math.max(0, Math.round(energy.value(intakeKcal + d)))))}>
                    {d > 0 ? '+' : '−'}
                    {energy.num(Math.abs(d))}
                  </Chip>
                ))}
              </div>

              <div>
                <span className="mb-1.5 block text-[13px] font-medium text-secondary">Over</span>
                <div className="surface-sunken flex gap-1 rounded-xl p-1" role="group" aria-label="Duration">
                  {WEEK_CHOICES.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setWeeks(w)}
                      aria-pressed={weeks === w}
                      className={`flex-1 rounded-lg py-2 text-[13px] font-semibold transition-colors ${
                        weeks === w ? 'bg-[var(--surface-card)] shadow-sm' : 'text-secondary'
                      }`}
                    >
                      {w === 52 ? '1 yr' : w === 26 ? '6 mo' : `${w} wk`}
                    </button>
                  ))}
                </div>
              </div>

              {projection && (
                <>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <Stat
                      label="Daily balance"
                      value={`${balance > 0 ? '+' : balance < 0 ? '−' : ''}${energy.num(Math.abs(balance))}`}
                      hint={Math.abs(balance) < 50 ? 'maintenance' : balance < 0 ? 'deficit' : 'surplus'}
                      className={balanceTone}
                    />
                    <Stat label="Per week" value={rateFmt(projection.startRate).replace('/wk', '')} hint="at the start" />
                    <Stat
                      label={`After ${weeks === 52 ? '1 yr' : weeks === 26 ? '6 mo' : `${weeks} wk`}`}
                      value={`${projection.changeKg < 0 ? '−' : projection.changeKg > 0 ? '+' : ''}${kgFmt(projection.changeKg)}`}
                      hint={`→ ${kgFmt(projection.endKg)}`}
                      className={balanceTone}
                    />
                  </div>

                  <div className="surface-sunken rounded-2xl p-3">
                    <p className="mb-1 text-[12.5px] font-semibold text-secondary">Projected weight</p>
                    <TrendChart
                      data={projection.points.map((p) => ({
                        date: addDays(today(), Math.round(p.week * 7)),
                        value: round1(kgToDisplay(p.kg, units)),
                      }))}
                      color={balance < 0 ? 'var(--color-ring-weight)' : 'var(--color-ring-calorie)'}
                      kind="area"
                      goal={targetKg ? round1(kgToDisplay(targetKg, units)) : undefined}
                      unit={` ${wUnit}`}
                      domainFromData
                      height={150}
                    />
                  </div>

                  <p className="text-[12.5px] leading-relaxed text-secondary">
                    {Math.abs(balance) < 50 ? (
                      <>About {energy.fmt(intakeKcal)} keeps your weight steady.</>
                    ) : (
                      <>
                        {energy.fmt(intakeKcal)} a day is a {energy.num(Math.abs(balance))} {energy.label}{' '}
                        {balance < 0 ? 'deficit' : 'surplus'}. A flat calculator would say{' '}
                        <b>
                          {kgFmt(projection.linearChangeKg)} {balance < 0 ? 'lost' : 'gained'}
                        </b>
                        ; because maintenance {balance < 0 ? 'falls' : 'rises'} with your weight, expect closer to{' '}
                        <b>{kgFmt(projection.changeKg)}</b>
                        {projection.settlesAtKg !== undefined && (
                          <>, levelling off near {kgFmt(projection.settlesAtKg)} if you stay on it</>
                        )}
                        .
                      </>
                    )}
                    {intakeKcal < floor && <> This is below the {energy.fmt(floor)} minimum we recommend.</>}
                  </p>
                </>
              )}

              <SaveButton
                state={applySave.state}
                onClick={() => void applySave.run(Math.round(intakeKcal))}
                disabled={!profile || isCurrentTarget || intakeKcal < 800}
                full
                savedLabel="Target updated"
              >
                {isCurrentTarget ? 'This is your daily target' : `Use ${energy.fmt(intakeKcal)} as my daily target`}
              </SaveButton>
            </Card>

            {/* ---------------------------------------- target weight */}
            <Card className="space-y-3">
              <SectionTitle>Reach a target weight</SectionTitle>
              <Field
                label="Target weight"
                value={targetStr}
                onChange={(e) => setTargetStr(e.target.value)}
                inputMode="decimal"
                suffix={wUnit}
                placeholder={weightStr || '65'}
              />
              {plan && pace && (
                plan.reachable ? (
                  <div className="tint-soft tint-brand rounded-2xl p-3.5">
                    <p className="text-[15px] font-bold">
                      ≈ {Math.ceil(plan.weeks)} weeks at “{pace.label}”
                    </p>
                    <p className="mt-0.5 text-[13px] opacity-85">
                      Around{' '}
                      {fromISODate(addDays(today(), Math.ceil(plan.weeks * 7))).toLocaleDateString(undefined, {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                      . Start at {energy.fmt(plan.startKcal)} and ease to {energy.fmt(plan.endKcal)} by the end, as
                      your maintenance changes.
                    </p>
                  </div>
                ) : (
                  <p className="tint-soft tint-amber rounded-2xl p-3.5 text-[13px]">
                    “{pace.label}” won’t get you to {kgFmt(targetKg ?? 0)}. Pick a{' '}
                    {(targetKg ?? 0) < weightKg ? 'loss' : 'gain'} pace above.
                  </p>
                )
              )}
              {plan?.reachable && targetKg && (
                <div className="grid grid-cols-3 gap-2">
                  {PACES.filter((p) => Math.sign(p.kgPerWeek) === Math.sign(targetKg - weightKg)).map((p) => {
                    const alt = planToTarget(input, targetKg, p.kgPerWeek);
                    if (!alt?.reachable) return null;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setPaceId(p.id);
                          setIntakeStr('');
                        }}
                        className={`hairline rounded-xl border p-2.5 text-center transition-colors ${
                          p.id === paceId && !intakeStr ? 'border-brand-500 tint-soft tint-brand' : 'hover:surface-sunken'
                        }`}
                      >
                        <span className="block text-[11.5px] text-secondary">{p.label}</span>
                        <span className="tabular block text-[15px] font-extrabold">{Math.ceil(alt.weeks)} wk</span>
                        <span className="tabular block text-[11px] text-muted">{energy.num(alt.startKcal)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* ------------------------------------------ suggestions */}
            <div>
              <div className="px-1 pt-2">
                <SectionTitle>Suggestions for you</SectionTitle>
              </div>
              <div className="space-y-2">
                {suggestions.map((s) => (
                  <div key={s.id} className={`accent-card tint-${s.tone} flex gap-3 p-3.5`}>
                    <span className="text-[20px] leading-none" aria-hidden>
                      {s.emoji}
                    </span>
                    <div className="min-w-0">
                      <p className="accent-title text-[14px] font-bold">{s.title}</p>
                      <p className="accent-body mt-0.5 text-[12.5px] leading-relaxed">{s.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="flex items-start gap-2 px-1 pt-1 text-[12px] text-muted">
          <IconInfo width={14} height={14} className="mt-0.5 shrink-0" />
          <p>
            Mifflin-St Jeor BMR × activity factor. Weight change uses {KCAL_PER_KG.toLocaleString()} kcal per kg and
            recalculates maintenance as your weight moves. Individuals vary by ±10% — treat these as a starting point
            and adjust from your weekly trend. Not medical advice.
          </p>
        </div>
      </div>
    </div>
  );
}

function HeroStat({ label, value, hint, small }: { label: string; value: string; hint: string; small?: boolean }) {
  return (
    <div className="pastel-chip rounded-2xl px-2 py-2.5">
      <p className="pastel-sub text-[11px] font-semibold">{label}</p>
      <p className={`tabular font-extrabold ${small ? 'text-[13px]' : 'text-[16px]'}`}>{value}</p>
      <p className="pastel-sub text-[10.5px]">{hint}</p>
    </div>
  );
}

function Stat({ label, value, hint, className = '' }: { label: string; value: string; hint: string; className?: string }) {
  return (
    <div className="surface-sunken rounded-2xl px-2 py-2.5">
      <p className="text-[11px] font-semibold text-secondary">{label}</p>
      <p className={`tabular text-[15px] font-extrabold ${className}`}>{value}</p>
      <p className="text-[10.5px] text-muted">{hint}</p>
    </div>
  );
}
