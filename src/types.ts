/** Shared domain types. `date` fields are always local ISO days: YYYY-MM-DD. */

export type MealSlot = 'breakfast' | 'morning_snack' | 'lunch' | 'evening_snack' | 'dinner';

export const MEAL_SLOTS: MealSlot[] = [
  'breakfast',
  'morning_snack',
  'lunch',
  'evening_snack',
  'dinner',
];

export const MEAL_SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: 'Breakfast',
  morning_snack: 'Morning Snack',
  lunch: 'Lunch',
  evening_snack: 'Evening Snack',
  dinner: 'Dinner',
};

/** Share of daily calories per slot — matches the reference app's split. */
export const MEAL_SLOT_SHARE: Record<MealSlot, number> = {
  breakfast: 0.25,
  morning_snack: 0.125,
  lunch: 0.25,
  evening_snack: 0.125,
  dinner: 0.25,
};

/** Energy display unit. */
export type EnergyUnit = 'kcal' | 'kj';

/** Named ways of spreading the day's calories across the five slots. */
export type MealPresetId = 'standard' | 'three' | 'two' | 'omad' | 'five' | 'custom';

export const MEAL_PRESETS: {
  id: Exclude<MealPresetId, 'custom'>;
  label: string;
  body: string;
  shares: Record<MealSlot, number>;
}[] = [
  {
    id: 'standard',
    label: 'Standard',
    body: 'Three meals and two snacks',
    shares: MEAL_SLOT_SHARE,
  },
  {
    id: 'three',
    label: 'Three meals',
    body: 'No snacks',
    shares: { breakfast: 0.3, morning_snack: 0, lunch: 0.35, evening_snack: 0, dinner: 0.35 },
  },
  {
    id: 'two',
    label: 'Two meals',
    body: 'A late first meal and dinner',
    shares: { breakfast: 0, morning_snack: 0, lunch: 0.5, evening_snack: 0, dinner: 0.5 },
  },
  {
    id: 'omad',
    label: 'One meal',
    body: 'Everything at dinner',
    shares: { breakfast: 0, morning_snack: 0, lunch: 0, evening_snack: 0, dinner: 1 },
  },
  {
    id: 'five',
    label: 'Five small',
    body: 'Even across all five',
    shares: { breakfast: 0.2, morning_snack: 0.2, lunch: 0.2, evening_snack: 0.2, dinner: 0.2 },
  },
];

/**
 * Parts of the day. Slots roll up into these so macros can be tracked against
 * a stretch of the day, not only the day as a whole.
 */
export type DayPeriod = 'morning' | 'afternoon' | 'night';

export const DAY_PERIODS: DayPeriod[] = ['morning', 'afternoon', 'night'];

export const DAY_PERIOD_LABEL: Record<DayPeriod, string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  night: 'Night',
};

/** Which slots make up each period. Order matches MEAL_SLOTS. */
export const DAY_PERIOD_SLOTS: Record<DayPeriod, MealSlot[]> = {
  morning: ['breakfast', 'morning_snack'],
  afternoon: ['lunch', 'evening_snack'],
  night: ['dinner'],
};

/** The slot whose header carries the period's expand button. */
export const DAY_PERIOD_ANCHOR: Record<DayPeriod, MealSlot> = {
  morning: 'breakfast',
  afternoon: 'lunch',
  night: 'dinner',
};

/**
 * Default share of the day's macros per period, summed from the member slots'
 * calorie shares so the two splits can never drift apart. Overridable per
 * profile via `Profile.periodShares`.
 */
export const DAY_PERIOD_SHARE: Record<DayPeriod, number> = DAY_PERIODS.reduce(
  (acc, period) => {
    acc[period] = DAY_PERIOD_SLOTS[period].reduce((sum, slot) => sum + MEAL_SLOT_SHARE[slot], 0);
    return acc;
  },
  {} as Record<DayPeriod, number>,
);

export interface Nutrients {
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  fibre: number;
}

export const ZERO_NUTRIENTS: Nutrients = { kcal: 0, protein: 0, fat: 0, carbs: 0, fibre: 0 };

/**
 * The micronutrients tracked per day.
 *
 * The original twelve were chosen because they are (a) commonly short in real
 * diets, (b) present in the bundled food-composition tables, and (c)
 * meaningful over a single day — and chromium was named explicitly as one to
 * leave out, since it is neither commonly short nor reliably tabulated.
 * Requested anyway, along with the rest of the B-complex, five more trace
 * minerals and the two headline omega-3s: added here, in `MICROS` and in the
 * AI schema, so an AI-read label, an AI-generated food, or one typed in by
 * hand can all carry them from day one. The bundled 170-food catalog in
 * `foods.seed.ts` / `micros.seed.ts` is *not* backfilled for them — inventing
 * plausible-looking chromium or EPA figures for a home-cooked dal is exactly
 * the "inventing precision" the original twelve were chosen to avoid, and
 * unlike the original twelve there is no verified composition table backing
 * numbers for these across the whole catalog. A barcode scan against Open
 * Food Facts (`lib/openfoodfacts.ts`) does carry real values for most of
 * these when the product's label reports them.
 */
export type MicroId =
  | 'iron'
  | 'calcium'
  | 'magnesium'
  | 'zinc'
  | 'potassium'
  | 'sodium'
  | 'iodine'
  | 'selenium'
  | 'copper'
  | 'manganese'
  | 'chromium'
  | 'vitaminA'
  | 'vitaminC'
  | 'vitaminD'
  | 'vitaminE'
  | 'vitaminB1'
  | 'vitaminB2'
  | 'vitaminB3'
  | 'vitaminB5'
  | 'vitaminB6'
  | 'vitaminB12'
  | 'folate'
  | 'epa'
  | 'dha';

/**
 * Micronutrient amounts, in each nutrient's own unit (see `MICROS`).
 *
 * Partial on purpose: a missing key means "not known for this food", which is
 * a different thing from zero, and the day view reports that gap as coverage
 * rather than quietly counting it as nothing.
 */
export type Micros = Partial<Record<MicroId, number>>;

/** One selectable portion of a food, e.g. "1 katori" or "2 roti/chapati". */
export interface Serving {
  label: string;
  grams: number;
  /** Default number of this serving shown when the food is picked. */
  defaultQty?: number;
}

export type FoodSource = 'seed' | 'openfoodfacts' | 'fatsecret' | 'ai' | 'custom' | 'snap';

export interface Food {
  id: string;
  name: string;
  brand?: string;
  barcode?: string;
  /** Nutrients per 100 g — the canonical basis for all maths. */
  per100g: Nutrients;
  /** Micronutrients per 100 g. Absent where the source carries none. */
  micros?: Micros;
  servings: Serving[];
  source: FoodSource;
  tags: string[];
  /** Bumped on every log, drives the "Frequently Tracked Foods" list. */
  useCount: number;
  lastUsedAt?: number;
  createdAt: number;
  verified?: boolean;
}

export interface MealItem {
  foodId?: string;
  name: string;
  qty: number;
  servingLabel: string;
  grams: number;
  nutrients: Nutrients;
  /** Micronutrients for this portion. Absent when the food carries none. */
  micros?: Micros;
  /** 0–10 ingredient score from the AI meal analysis. */
  score?: number;
  note?: string;
}

export interface Meal {
  id: string;
  date: string;
  slot: MealSlot;
  items: MealItem[];
  snapId?: string;
  healthScore?: number;
  aiNote?: string;
  createdAt: number;
}

/**
 * A portion you pinned to a meal slot.
 *
 * The unit here is a *saved portion*, not a saved food: "2 rotis" is a fact
 * about your breakfast, not about roti, so a flag on `Food` could never hold
 * it. Storing `MealItem[]` — the same shape a `Meal` already stores — means one
 * favourite covers both "1 katori dal" and the whole "2 roti + dal + curd"
 * usual, with no second concept, and the macros are frozen exactly as you
 * entered them rather than drifting when the underlying food is edited.
 *
 * Nothing is ever added here automatically. `order` is yours to set.
 */
export interface Favourite {
  id: string;
  slot: MealSlot;
  /** Defaults to the single item's name; set explicitly for a combo. */
  label?: string;
  items: MealItem[];
  /** Manual position within the slot, ascending. */
  order: number;
  useCount: number;
  lastUsedAt?: number;
  createdAt: number;
}

export type SnapStatus = 'pending' | 'analysing' | 'ready' | 'logged' | 'failed';

/**
 * A photo's metadata and its thumbnail.
 *
 * The full-resolution capture deliberately lives in a separate table. IndexedDB
 * hands back whole records, so with the full image on this row every listing —
 * the Home rail, the gallery — deserialised megabytes of JPEG just to draw
 * 80px squares. The thumb stays here because a listing genuinely needs it.
 */
export interface Snap {
  id: string;
  date: string;
  thumb: Blob;
  width: number;
  height: number;
  status: SnapStatus;
  mealId?: string;
  autoTracked: boolean;
  /** AI result held here until the user confirms and it becomes a Meal. */
  analysis?: SnapAnalysis;
  error?: string;
  createdAt: number;
}

/** The full-resolution capture, keyed by its snap's id. */
export interface SnapImage {
  id: string;
  blob: Blob;
}

export interface SnapAnalysis {
  title: string;
  items: MealItem[];
  totals: Nutrients;
  healthScore: number;
  take: string;
  confidence?: 'low' | 'medium' | 'high';
}

export interface WaterEntry {
  date: string;
  glasses: number;
  goalGlasses: number;
  /** ml per glass, so the UI can show both glasses and volume. */
  glassMl: number;
  updatedAt: number;
}

export interface SleepEntry {
  date: string;
  bedtime: string;
  wake: string;
  durationMin: number;
  quality?: 1 | 2 | 3 | 4 | 5;
  note?: string;
  updatedAt: number;
}

export interface WeightEntry {
  date: string;
  kg: number;
  note?: string;
  updatedAt: number;
}

export type WorkoutIntensity = 'light' | 'moderate' | 'vigorous';

export type ExerciseKind = 'strength' | 'cardio' | 'flexibility' | 'sport';

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'machine'
  | 'cable'
  | 'kettlebell'
  | 'bodyweight'
  | 'band'
  | 'other';

export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'core'
  | 'fullbody';

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  machine: 'Machine',
  cable: 'Cable',
  kettlebell: 'Kettlebell',
  bodyweight: 'Bodyweight',
  band: 'Band',
  other: 'Other',
};

export const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  core: 'Core',
  fullbody: 'Full body',
};

/** A catalog entry. Mirrors `Food`: seeded, searchable, usage-ranked. */
export interface Exercise {
  id: string;
  name: string;
  kind: ExerciseKind;
  /** Metabolic equivalent, from the Compendium of Physical Activities. */
  met: number;
  /** Primary muscle first. */
  muscles: MuscleGroup[];
  equipment: Equipment;
  tags: string[];
  defaultSets?: number;
  defaultReps?: number;
  defaultDurationMin?: number;
  /** Planks and hangs are counted in seconds, not reps. */
  repUnit?: 'reps' | 'sec';
  source: 'seed' | 'custom' | 'ai';
  useCount: number;
  lastUsedAt?: number;
}

export interface ExerciseSet {
  /** Repetitions, or seconds when the exercise's `repUnit` is 'sec'. */
  reps: number;
  weightKg?: number;
  done?: boolean;
}

/**
 * One exercise inside a session.
 *
 * `name`, `kind` and `met` are denormalised snapshots rather than lookups, so
 * renaming or deleting a catalog entry never rewrites what you did last month.
 */
export interface LoggedExercise {
  exerciseId: string;
  name: string;
  kind: ExerciseKind;
  met: number;
  /** Strength work. Absent for cardio, flexibility and sport. */
  sets?: ExerciseSet[];
  /**
   * Minutes this took. Entered directly for cardio; derived from time under
   * tension plus rest for strength, so a session's duration and its calorie
   * estimate are always computed from the same number.
   */
  durationMin?: number;
  intensity: WorkoutIntensity;
  kcal: number;
  note?: string;
}

/**
 * A workout session.
 *
 * `type`, `durationMin` and `kcal` are roll-ups kept populated for the ten
 * places that read a workout as a single figure (day totals, streak, calendar
 * dots, AI context, export). `exercises` is absent on rows logged before
 * sessions existed, and those still render and still count.
 */
export interface WorkoutEntry {
  id: string;
  date: string;
  type: string;
  durationMin: number;
  kcal: number;
  intensity: WorkoutIntensity;
  note?: string;
  createdAt: number;
  exercises?: LoggedExercise[];
  title?: string;
}

export interface StepsEntry {
  date: string;
  count: number;
  goal: number;
  source: 'manual' | 'sensor';
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  /**
   * A photo the user attached, downscaled to the same 1024 px JPEG Snap sends.
   * Kept so the thread still shows it, and so a follow-up question about it
   * can be answered. Not included in data exports.
   */
  image?: Blob;
  /** Set while a streaming reply is still being written. */
  streaming?: boolean;
  error?: boolean;
}

export interface Insight {
  id: string;
  date: string;
  title: string;
  body: string;
  chips: string[];
  read: boolean;
  createdAt: number;
}

/** What a diet plan may contain. Ordered from most to least restrictive. */
export type DietType = 'vegan' | 'veg' | 'egg' | 'nonveg';

export const DIET_TYPE_LABEL: Record<DietType, string> = {
  vegan: 'Vegan',
  veg: 'Vegetarian',
  egg: 'Eggetarian',
  nonveg: 'Non-veg',
};

/** What a diet plan leans towards, on top of hitting the calorie target. */
export type DietFocus = 'balanced' | 'high_protein' | 'low_carb';

export const DIET_FOCUS_LABEL: Record<DietFocus, string> = {
  balanced: 'Balanced',
  high_protein: 'High protein',
  low_carb: 'Low carb',
};

export interface DietPrefs {
  diet: DietType;
  focus: DietFocus;
  /** 3 or 7 — a weekend-sized plan or a full week. */
  days: number;
  /** Lower-cased words; a meal containing any of them is never planned. */
  avoid: string[];
}

export const DEFAULT_DIET_PREFS: DietPrefs = {
  diet: 'veg',
  focus: 'balanced',
  days: 3,
  avoid: [],
};

/**
 * One planned meal.
 *
 * `items` is what makes a plan loggable: the same `MealItem` snapshot a diary
 * meal stores, so logging a planned meal is a copy rather than a guess. Plans
 * saved before itemised plans existed carry only `suggestion` and `kcal`, and
 * still render.
 */
export interface PlanMeal {
  slot: MealSlot;
  /** The dish, e.g. "Rajma chawal with salad". Absent on older plans. */
  name?: string;
  suggestion: string;
  kcal: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  items?: MealItem[];
  /** Which bundled template produced it, so a swap can skip it. Local plans only. */
  templateId?: string;
}

export interface PlanDay {
  label: string;
  meals: PlanMeal[];
}

export interface Plan {
  id: string;
  kind: 'diet' | 'workout';
  title: string;
  summary: string;
  days: PlanDay[];
  workouts?: { day: string; focus: string; detail: string; minutes: number }[];
  /** Absent on plans from before the offline planner, all of which were AI. */
  source?: 'ai' | 'local';
  prefs?: DietPrefs;
  createdAt: number;
}

/**
 * One fasting window. Open while `endAt` is unset; at most one is open at a
 * time, which `startFast` enforces.
 */
export interface FastEntry {
  id: string;
  startAt: number;
  endAt?: number;
  /** The goal the fast was started with, so changing the default later doesn't rewrite history. */
  targetHours: number;
  note?: string;
}

export type GlucoseContext = 'fasting' | 'before_meal' | 'after_meal' | 'bedtime' | 'random';

export const GLUCOSE_CONTEXT_LABEL: Record<GlucoseContext, string> = {
  fasting: 'Fasting',
  before_meal: 'Before a meal',
  after_meal: '2 h after a meal',
  bedtime: 'Bedtime',
  random: 'Random',
};

/** A blood-glucose reading, always stored in mg/dL whatever the display unit. */
export interface GlucoseEntry {
  id: string;
  date: string;
  at: number;
  mgdl: number;
  context: GlucoseContext;
  note?: string;
}

export type Goal = 'lose' | 'maintain' | 'gain';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type Sex = 'male' | 'female' | 'other';
export type UnitSystem = 'metric' | 'imperial';

export interface Profile {
  id: 'me';
  name: string;
  sex: Sex;
  birthYear: number;
  heightCm: number;
  startWeightKg: number;
  targetWeightKg?: number;
  goal: Goal;
  activity: ActivityLevel;
  targets: Nutrients;
  /** Set when the user overrides the computed calorie target. */
  targetsManual: boolean;
  /**
   * Fraction of the day's targets allotted to each period, as decimals that
   * add up to 1. Absent means the DAY_PERIOD_SHARE defaults.
   */
  periodShares?: Record<DayPeriod, number>;
  /**
   * How the day's calories are spread across meal slots. Absent means the
   * `standard` preset — the split the app has always used.
   */
  mealPreset?: MealPresetId;
  /** Per-slot shares (decimals summing to 1), only read when the preset is `custom`. */
  mealShares?: Record<MealSlot, number>;
  /**
   * Micronutrient targets set by hand, in each nutrient's own unit. A missing
   * key falls back to the age- and sex-adjusted reference intake.
   */
  microGoals?: Micros;
  /**
   * Maintenance calories measured from this person's own intake and weight
   * trend, replacing the Mifflin-St Jeor × activity estimate when set. See
   * `lib/adaptive.ts`.
   */
  adaptiveTdee?: number;
  /** When it was measured, so the UI can say how current it is. */
  adaptiveAt?: number;
  /**
   * Ease the deficit (or surplus) off over the last few kilograms before the
   * target weight, landing on maintenance rather than overshooting.
   */
  taperNearGoal?: boolean;
  units: UnitSystem;
  waterGoalGlasses: number;
  sleepGoalMin: number;
  stepGoal: number;
  workoutKcalGoal: number;
  createdAt: number;
}

/**
 * `system` follows the OS and resolves to light or dark; the other four are
 * explicit. Sepia is a warm light theme for reading, black is true #000 for
 * OLED screens — on those it genuinely saves power, which "dark" does not.
 */
export type ThemeId = 'system' | 'light' | 'sepia' | 'dark' | 'black';

/** Resolved themes — what actually gets painted, so never `system`. */
export type ResolvedTheme = Exclude<ThemeId, 'system'>;

export const THEMES: { id: ThemeId; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'sepia', label: 'Sepia' },
  { id: 'dark', label: 'Dark' },
  { id: 'black', label: 'Black' },
];

/**
 * Typeface options. All four are system-available or already-bundled stacks —
 * no new webfont fetch — so the offline-first guarantee (see the font-face
 * comment in styles/index.css) holds for every choice, not just the default.
 */
export type FontFamilyId = 'sans' | 'system' | 'serif' | 'mono';

export const FONT_FAMILIES: { id: FontFamilyId; label: string }[] = [
  { id: 'sans', label: 'Default' },
  { id: 'system', label: 'System' },
  { id: 'serif', label: 'Serif' },
  { id: 'mono', label: 'Mono' },
];

/** Overall text/UI scale. Applied as a page zoom, so it grows everything a
 *  browser's own zoom would — including the many components sized in
 *  fixed pixels, which a root `font-size` change alone would not reach. */
export type FontSizeId = 'sm' | 'md' | 'lg' | 'xl';

export const FONT_SIZES: { id: FontSizeId; label: string }[] = [
  { id: 'sm', label: 'S' },
  { id: 'md', label: 'M' },
  { id: 'lg', label: 'L' },
  { id: 'xl', label: 'XL' },
];

export type ProviderId = 'anthropic' | 'gemini' | 'openrouter';

/**
 * FatSecret Platform API credentials.
 *
 * Unlike the AI providers, FatSecret cannot be called straight from a browser:
 * their token endpoint sends no CORS headers, and credentials are pinned to
 * whitelisted IP addresses. `proxyUrl` points at a small worker that holds the
 * secret and does the token exchange — see `proxy/fatsecret-worker.js`. The
 * direct path is still attempted when no proxy is set, because a diagnosis
 * beats a silent missing feature.
 */
export interface FatSecretConfig {
  enabled: boolean;
  clientId: string;
  clientSecret: string;
  /** When set, every call goes here instead of to FatSecret directly. */
  proxyUrl: string;
  /** OAuth scopes. `basic` is all a free key gets; Premier adds `barcode`. */
  scope: string;
  /** ISO country code biasing results to local brands, e.g. "IN". */
  region: string;
}

export const DEFAULT_FATSECRET: FatSecretConfig = {
  enabled: false,
  clientId: '',
  clientSecret: '',
  proxyUrl: '',
  scope: 'basic',
  region: 'IN',
};

export interface Settings {
  id: 'app';
  provider: ProviderId;
  apiKeys: Partial<Record<ProviderId, string>>;
  models: Partial<Record<ProviderId, string>>;
  fatsecret: FatSecretConfig;
  autoTrack: boolean;
  theme: ThemeId;
  fontFamily: FontFamilyId;
  fontSize: FontSizeId;
  onboardingDone: boolean;
  lastInsightDate?: string;
  /** Set on every successful export, so the app can say how stale a backup is. */
  lastBackupAt?: number;
  /** Days before the overdue nudge appears. 0 disables it. */
  backupRemindDays?: number;
  /**
   * Which micronutrient back-fill has been applied to already-logged meals.
   * Absent on installs that predate micronutrients, which is exactly the case
   * the back-fill exists to repair. Bumped when the seed data gains figures
   * that earlier logs should retroactively pick up.
   */
  microBackfillVersion?: number;
  /**
   * Whether walking counts toward the day's calories burned.
   *
   * On by default, but switchable because the app cannot tell a logged walking
   * workout apart from the steps that same walk produced. Anyone who logs both
   * is counting one walk twice, and only they know which they meant.
   */
  countStepKcal?: boolean;
  /** Shows the frame-rate readout. Off by default; a diagnostic, not a feature. */
  showFps?: boolean;
  /**
   * How long confirmation toasts (and their Undo) stay up, in seconds. Absent
   * means the Toast default (3 s). Errors ignore it: they stay until handled.
   */
  undoSeconds?: number;
  /** Last diet-plan preferences, so the Plans screen opens where it was left. */
  dietPrefs?: DietPrefs;
  /** Default fasting window in hours (16 for 16:8). */
  fastTargetHours?: number;
  glucoseUnit?: 'mgdl' | 'mmol';
  /** Display unit for energy. Everything is stored in kcal regardless. */
  energyUnit?: EnergyUnit;
  /**
   * Share of calories burned (workouts + counted steps) added back to the
   * day's budget, 0–100. Absent means 100, the behaviour before it existed.
   */
  eatBackPct?: number;
  /**
   * Hour (0–5) the diary day starts at. A snack at 1 am with this set to 3
   * still belongs to the evening before. Absent means midnight.
   */
  dayStartHour?: number;
  /** Re-measure maintenance calories weekly and apply it automatically. */
  adaptiveAuto?: boolean;
  /**
   * Show AI-only features. Off hides Snap, Voice and the coach, and stops
   * every request to a model even when a key is saved.
   */
  showAi?: boolean;
  /** Micronutrients left off the Micronutrients screen and the on-track counts. */
  hiddenMicros?: MicroId[];
  /** Badge the installed app's icon with main meals still to log today. */
  appBadge?: boolean;
}
