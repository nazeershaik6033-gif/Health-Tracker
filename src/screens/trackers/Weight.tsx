import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '@/stores/useApp';
import { useWeightHistory } from '@/stores/useDay';
import { getWeight, restoreWeight, saveProfile, setWeight } from '@/db/repo';
import { displayToKg, kgToDisplay, weightUnit } from '@/lib/nutrition';
import { relativeDayLabel } from '@/lib/date';
import { TrendChart } from '@/components/TrendChart';
import { trendRatePerWeek, weightTrend } from '@/lib/weightTrend';
import { Card, Field, PageHeader, SaveButton, SavedHint, SectionTitle } from '@/components/ui';
import { IconChevronRight, IconFlame, IconScale } from '@/components/icons';
import { RollingNumber } from '@/components/RollingNumber';
import { useSaveAction } from '@/lib/useSaveAction';
import { useChangePulse } from '@/lib/useChangePulse';

export default function Weight() {
  const { profile, selectedDate, refreshProfile, showToast } = useApp();
  const history = useWeightHistory(120);

  const units = profile?.units ?? 'metric';
  const unit = weightUnit(units);
  const latest = history?.length ? history[history.length - 1] : undefined;
  const start = profile?.startWeightKg ?? latest?.kg ?? 0;
  const target = profile?.targetWeightKg;

  const [input, setInput] = useState('');
  const [targetInput, setTargetInput] = useState(
    target ? String(Math.round(kgToDisplay(target, units) * 10) / 10) : '',
  );
  const [editingTarget, setEditingTarget] = useState(false);

  // The smoothed trend, not the last reading, is what "to go" and the rate
  // follow — a salty dinner is not a kilo of progress lost.
  const trend = useMemo(() => weightTrend(history ?? []), [history]);
  const trendKg = trend.length ? trend[trend.length - 1].trend : undefined;
  const rate = useMemo(() => trendRatePerWeek(trend), [trend]);

  const changeKg = latest ? latest.kg - start : 0;
  const changePulse = useChangePulse(latest?.kg);

  // What the field held when it last saved. The value stays in the field
  // after a save — clearing it made a successful save look like nothing had
  // happened — and the button rests until it is changed again.
  const [savedInput, setSavedInput] = useState<string>();
  const [savedAt, setSavedAt] = useState<number>();

  const logSave = useSaveAction(async (value: number, date: string) => {
    const previous = await getWeight(date);
    await setWeight(date, displayToKg(value, units));
    await refreshProfile();
    setSavedInput(String(value));
    setSavedAt(Date.now());
    showToast({
      message: previous ? 'Weigh-in updated' : 'Weigh-in saved',
      detail: `${value.toFixed(1)} ${unit} · ${relativeDayLabel(date)}`,
      actionLabel: 'Undo',
      onAction: async () => {
        await restoreWeight(date, previous);
        await refreshProfile();
        setSavedInput(undefined);
        setSavedAt(undefined);
      },
    });
  }, { errorMessage: "Couldn't save your weigh-in" });

  function log() {
    const value = Number(input);
    if (!value || value <= 0) return;
    void logSave.run(value, selectedDate);
  }

  const targetSave = useSaveAction(async (value: number) => {
    await saveProfile({ targetWeightKg: value > 0 ? displayToKg(value, units) : undefined });
    await refreshProfile();
    setEditingTarget(false);
  }, { errorMessage: "Couldn't save your target" });

  return (
    <div className="pb-6">
      <PageHeader
        title="Weight"
        subtitle={latest ? `Last logged ${relativeDayLabel(latest.date)}` : 'Not logged yet'}
      />

      <div className="space-y-3 px-4 pt-3">
        <Card className="py-6 text-center">
          <p className="text-4xl font-extrabold">
            {latest ? (
              <RollingNumber
                value={Math.round(kgToDisplay(latest.kg, units) * 10) / 10}
                format={(n) => n.toFixed(1)}
              />
            ) : (
              '—'
            )}
            <span className="ml-1 text-lg font-bold text-muted">{unit}</span>
          </p>
          {latest && (
            <p
              key={changePulse.pulseKey}
              className={`tabular mt-2 inline-block rounded-full px-3 py-1 text-[13px] font-semibold ${
                changePulse.pulsing ? 'animate-change-glow' : ''
              } ${
                changeKg < 0
                  ? 'tint-soft tint-brand'
                  : changeKg > 0
                    ? 'tint-soft tint-warm'
                    : 'text-muted'
              }`}
            >
              {changeKg === 0
                ? 'Same as your starting weight'
                : `${Math.abs(kgToDisplay(changeKg, units)).toFixed(1)} ${unit} ${
                    changeKg < 0 ? 'lost' : 'gained'
                  } since you started`}
            </p>
          )}
          {trendKg !== undefined && trend.length > 1 && (
            <p className="tabular mt-1 text-[12.5px] text-secondary">
              Trend {kgToDisplay(trendKg, units).toFixed(1)} {unit}
              {rate !== undefined &&
                Math.abs(rate) >= 0.05 &&
                ` · ${rate < 0 ? '▼' : '▲'} ${Math.abs(kgToDisplay(rate, units)).toFixed(2)} ${unit}/week`}
              {rate !== undefined && Math.abs(rate) < 0.05 && ' · holding steady'}
            </p>
          )}
          {target && latest && (
            <p className="tabular mt-1 text-[12.5px] text-secondary">
              {Math.abs(kgToDisplay((trendKg ?? latest.kg) - target, units)).toFixed(1)} {unit} to go
            </p>
          )}
        </Card>

        <Card className="space-y-3">
          <SectionTitle>Log a weigh-in</SectionTitle>
          <div className="flex items-end gap-2">
            <Field
              value={input}
              onChange={(e) => setInput(e.target.value)}
              inputMode="decimal"
              placeholder={latest ? kgToDisplay(latest.kg, units).toFixed(1) : '70'}
              suffix={unit}
              className="flex-1"
              hint={
                savedAt
                  ? `Saved on this device at ${new Date(savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
                  : `Logs to ${relativeDayLabel(selectedDate)}`
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') log();
              }}
            />
            <SaveButton
              state={logSave.state}
              onClick={log}
              disabled={!Number(input) || input === savedInput}
              className="mb-5"
            >
              Save
            </SaveButton>
          </div>
        </Card>

        <Card>
          <SectionTitle
            action={
              <span className="flex items-center gap-3">
                <SavedHint state={targetSave.state} />
                <button
                  type="button"
                  onClick={() => setEditingTarget((v) => !v)}
                  className="text-[12.5px] font-semibold text-brand-600"
                >
                  {editingTarget ? 'Cancel' : target ? 'Edit' : 'Set'}
                </button>
              </span>
            }
          >
            Target weight
          </SectionTitle>
          {editingTarget ? (
            <div className="flex items-end gap-2">
              <Field
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                inputMode="decimal"
                suffix={unit}
                className="flex-1"
                hint="Leave blank to clear"
              />
              <SaveButton
                state={targetSave.state}
                onClick={() => void targetSave.run(Number(targetInput))}
                className="mb-5"
              >
                Save
              </SaveButton>
            </div>
          ) : (
            <p className="text-[13px] text-secondary">
              {target
                ? `${kgToDisplay(target, units).toFixed(1)} ${unit}. Your calorie target follows your current weight automatically${
                    profile?.taperNearGoal ? ', and eases to maintenance over the last 3 kg' : ''
                  }.`
                : 'No target set. Setting one shows progress on the home screen.'}
            </p>
          )}
        </Card>

        <Card>
          <SectionTitle>Trend</SectionTitle>
          {trend.length > 1 ? (
            <TrendChart
              data={trend.map((w) => ({
                date: w.date,
                value: Math.round(kgToDisplay(w.kg, units) * 10) / 10,
              }))}
              trend={trend.map((w) => kgToDisplay(w.trend, units))}
              color="var(--color-ring-weight)"
              kind="area"
              goal={target ? Math.round(kgToDisplay(target, units) * 10) / 10 : undefined}
              unit={` ${unit}`}
              domainFromData
            />
          ) : (
            <p className="py-8 text-center text-[13px] text-muted">
              Log at least two weigh-ins to see a trend.
            </p>
          )}
        </Card>

        <Link to="/tools/calories" className="surface-card flex items-center gap-3 p-3.5">
          <span className="tint-warm flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl">
            <IconFlame width={19} height={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-bold">How fast will I reach it?</span>
            <span className="block text-[12px] text-secondary">Open the calorie calculator</span>
          </span>
          <IconChevronRight width={18} height={18} className="text-muted" />
        </Link>

        <div className="flex items-start gap-2 px-1 text-[12px] text-muted">
          <IconScale width={14} height={14} className="mt-0.5 shrink-0" />
          <p>
            Weigh yourself at the same time of day, ideally first thing. Day-to-day swings of a
            kilo are water, not fat — the trend line is what matters. It is a 10% moving
            average (The Hacker&apos;s Diet method), so one heavy morning barely moves it.
          </p>
        </div>
      </div>
    </div>
  );
}
