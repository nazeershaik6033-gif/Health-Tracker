import { create } from 'zustand';
import type { MealSlot, Profile, Settings } from '@/types';
import { DEFAULT_SETTINGS, ensureSeeded, getProfile, getSettings, saveSettings } from '@/db/repo';
import { db } from '@/db/schema';
import { setDayStartHour, today } from '@/lib/date';

/**
 * What a toast says and how it behaves.
 *
 * Toasts are for things that can be undone or that happened off-screen ("Chai
 * added to Breakfast"). A save the user is looking at confirms itself in place
 * — the button ticks and the number moves — so it doesn't also need one.
 */
export interface ToastState {
  id: number;
  /** What happened and where: "Chai added to Breakfast", never just "Saved". */
  message: string;
  /** Second line: the numbers behind it, e.g. "35 kcal · 1 cup". */
  detail?: string;
  /**
   * 'success' (default) for something done, 'warn' for a refusal that kept the
   * user's input, 'error' for a save that failed. Each gets its own icon and
   * colour so a refusal never reads like a confirmation.
   */
  tone?: 'success' | 'warn' | 'error';
  /** An emoji in place of the tone's icon, e.g. 💧 for water. */
  icon?: string;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  /**
   * How long it stays, in ms. Defaults to the Settings undo timer (3 s unless changed) —
   * and to staying until dismissed for errors, which need handling.
   */
  duration?: number;
}

/** Toasts beyond this many are dropped, oldest first. */
const MAX_TOASTS = 3;

/**
 * A prompt the user has to answer before something irreversible happens.
 *
 * Global like the toast rather than local to each screen: deletes live on five
 * screens and inside two sheets, and a per-screen dialog would mean six copies
 * of the same state and markup.
 */
export interface ConfirmState {
  id: number;
  title: string;
  body?: string;
  confirmLabel?: string;
  /** Paints the confirm button red. On by default — these are deletes. */
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}

interface AppState {
  ready: boolean;
  profile?: Profile;
  settings: Settings;
  /** The day every screen is currently showing. */
  selectedDate: string;
  /** What the app last believed the current date to be. See `syncToToday`. */
  todayDate: string;
  /** Oldest first; the newest sits at the bottom of the stack. */
  toasts: ToastState[];
  confirm?: ConfirmState;
  /** Slot pre-selected when the user came from the meal picker. */
  pendingSlot?: MealSlot;

  init: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  setSettings: (patch: Partial<Settings>) => Promise<void>;
  setSelectedDate: (date: string) => void;
  syncToToday: () => void;
  setPendingSlot: (slot?: MealSlot) => void;
  /** Shows a toast and returns its id. */
  showToast: (t: Omit<ToastState, 'id'>) => number;
  /** Dismisses one toast, or all of them when no id is given. */
  dismissToast: (id?: number) => void;
  showConfirm: (c: Omit<ConfirmState, 'id'>) => void;
  dismissConfirm: () => void;
}

let toastSeq = 0;
let confirmSeq = 0;
/** Shared across concurrent init() calls so startup work runs exactly once. */
let initPromise: Promise<void> | undefined;

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  settings: DEFAULT_SETTINGS,
  selectedDate: today(),
  todayDate: today(),
  toasts: [],

  async init() {
    // StrictMode invokes the init effect twice in dev, and a user can open two
    // tabs at once. Share one in-flight promise so the work happens once.
    if (initPromise) return initPromise;

    initPromise = (async () => {
      const seed = ensureSeeded().catch((err) => {
        // Seeding is best-effort. A failure here must not strand the app on
        // its loading skeleton — the bundled food list may be incomplete, but
        // everything else still works.
        console.error('Food database seeding failed:', err);
      });

      // A returning install already has its catalog, so the seed pass (which
      // reads every bundled food and exercise back to look for new ones) runs
      // behind the first screen instead of in front of it — it was the bulk
      // of the wait on every launch, to add nothing on all but the first.
      // Live queries pick up anything it does add. A first run has no
      // settings row yet and still waits: onboarding leads straight into
      // food search, which needs the catalog.
      let returning = false;
      try {
        returning = Boolean(await db.settings.get('app'));
      } catch {
        // Unreadable storage is handled below; fall through and wait.
      }
      if (!returning) await seed;

      try {
        const [profile, settings] = await Promise.all([getProfile(), getSettings()]);
        // Before anything reads the date: the store was created with a
        // midnight-based today, which is wrong for a 1 am launch with a 3 am
        // day start. Re-pin both, since nothing has been chosen yet.
        setDayStartHour(settings.dayStartHour);
        set({ profile, settings, ready: true, selectedDate: today(), todayDate: today() });
      } catch (err) {
        // IndexedDB can be unavailable outright (private browsing in some
        // browsers, storage disabled). Come up with defaults rather than
        // rendering nothing at all.
        console.error('Could not read local data:', err);
        set({ settings: DEFAULT_SETTINGS, ready: true });
      }
    })();

    return initPromise;
  },

  async refreshProfile() {
    set({ profile: await getProfile() });
  },

  async refreshSettings() {
    set({ settings: await getSettings() });
  },

  async setSettings(patch) {
    await saveSettings(patch);
    set({ settings: { ...get().settings, ...patch } });
    if ('dayStartHour' in patch) {
      setDayStartHour(patch.dayStartHour);
      // Moving the boundary can change which day "today" is right now.
      get().syncToToday();
    }
  },

  setSelectedDate(date) {
    set({ selectedDate: date });
  },

  /**
   * Rolls the app onto the new day once the clock has passed midnight.
   *
   * Only moves `selectedDate` if it was still pinned to what the app thought
   * today was. Someone reviewing last Tuesday keeps looking at last Tuesday —
   * having the screen jump to today underneath them would be worse than the
   * stale date this fixes.
   */
  syncToToday() {
    const now = today();
    const { todayDate, selectedDate } = get();
    if (now === todayDate) return;
    set({
      todayDate: now,
      selectedDate: selectedDate === todayDate ? now : selectedDate,
    });
  },

  setPendingSlot(slot) {
    set({ pendingSlot: slot });
  },

  showToast(t) {
    const id = ++toastSeq;
    // Stacked rather than replaced: logging three foods in a row used to
    // leave only the last one's Undo reachable. The timers live in the
    // Toaster, so a toast can pause while it is being touched.
    set({ toasts: [...get().toasts, { ...t, id }].slice(-MAX_TOASTS) });
    return id;
  },

  dismissToast(id) {
    set({ toasts: id === undefined ? [] : get().toasts.filter((t) => t.id !== id) });
  },

  showConfirm(c) {
    set({ confirm: { ...c, id: ++confirmSeq } });
  },

  dismissConfirm() {
    set({ confirm: undefined });
  },
}));

/** True once the user has finished onboarding and has a profile row. */
export const useOnboarded = () =>
  useApp((s) => s.ready && Boolean(s.profile) && s.settings.onboardingDone);
