import { Suspense, lazy, useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { useApp } from '@/stores/useApp';
import { useTheme } from '@/lib/theme';
import { useTypography } from '@/lib/typography';
import { useDayRollover } from '@/lib/dayRollover';
import { useAppBadge } from '@/lib/badge';
import { requestPersistence } from '@/lib/storage';
import { adaptiveDue, measureMaintenance } from '@/lib/adaptive';
import { saveProfile } from '@/db/repo';
import { formatEnergy } from '@/lib/energy';
import { routeDirection } from '@/lib/motion';
import { depthDirection, historyIdx, prefetchWhenIdle, recordEntry } from '@/lib/nav';
import { BottomNav, NAV_ORDER } from '@/components/BottomNav';
import { FpsMeter } from '@/components/FpsMeter';
import { Toast } from '@/components/Toast';
import { GoalWatcher } from '@/components/GoalWatcher';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Skeleton } from '@/components/ui';

// The daily-use path is eager so the first paint after launch is immediate.
import Home from '@/screens/Home';
import Diet from '@/screens/Diet';
import LogSheet from '@/screens/LogSheet';
import Search from '@/screens/Search';
import Onboarding from '@/screens/Onboarding';

// Everything else is lazy. Two groups dominate the bundle and neither is
// needed to open the app: the charting library behind every tracker and the
// Streaks view, and the camera / wasm-decoder / OCR stack.
const loadSettings = () => import('@/screens/Settings');
const Settings = lazy(loadSettings);
// Lazy: it pulls in RingProgress-per-cell and the day bundle, and it is a
// deliberate navigation rather than part of the launch path.
const loadCalendarScreen = () => import('@/screens/Calendar');
const CalendarScreen = lazy(loadCalendarScreen);
// Lazy: reached by tapping a figure on the day summary, never on launch.
const loadMacroBreakdown = () => import('@/screens/MacroBreakdown');
const MacroBreakdown = lazy(loadMacroBreakdown);
// Lazy: reached by tapping a nutrient on the Micronutrients screen.
const loadMicroBreakdown = () => import('@/screens/MicroBreakdown');
const MicroBreakdown = lazy(loadMicroBreakdown);
const loadFoodEditor = () => import('@/screens/FoodEditor');
const FoodEditor = lazy(loadFoodEditor);
// Lazy: the zip/XML reader is dead weight for everyone who never imports.
const loadImportHealth = () => import('@/screens/ImportHealth');
const ImportHealth = lazy(loadImportHealth);
const loadGlobalSearch = () => import('@/screens/GlobalSearch');
const GlobalSearch = lazy(loadGlobalSearch);
// Lazy: a deliberate drill-down from the day, not part of the launch path.
const loadMicros = () => import('@/screens/Micros');
const Micros = lazy(loadMicros);
const loadRecipeBuilder = () => import('@/screens/RecipeBuilder');
const RecipeBuilder = lazy(loadRecipeBuilder);
const loadStreaks = () => import('@/screens/Streaks');
const Streaks = lazy(loadStreaks);
const loadPlans = () => import('@/screens/Plans');
const Plans = lazy(loadPlans);
const loadCoach = () => import('@/screens/Coach');
const Coach = lazy(loadCoach);
const loadMealScore = () => import('@/screens/MealScore');
const MealScore = lazy(loadMealScore);
const loadWater = () => import('@/screens/trackers/Water');
const Water = lazy(loadWater);
const loadSleep = () => import('@/screens/trackers/Sleep');
const Sleep = lazy(loadSleep);
const loadWeight = () => import('@/screens/trackers/Weight');
const Weight = lazy(loadWeight);
const loadWorkout = () => import('@/screens/trackers/Workout');
const Workout = lazy(loadWorkout);
const loadSteps = () => import('@/screens/trackers/Steps');
const Steps = lazy(loadSteps);
const loadFasting = () => import('@/screens/trackers/Fasting');
const Fasting = lazy(loadFasting);
const loadGlucose = () => import('@/screens/trackers/Glucose');
const Glucose = lazy(loadGlucose);
const loadExerciseDetail = () => import('@/screens/ExerciseDetail');
const ExerciseDetail = lazy(loadExerciseDetail);
const loadSnap = () => import('@/screens/Snap');
const Snap = lazy(loadSnap);
const loadSnapGallery = () => import('@/screens/SnapGallery');
const SnapGallery = lazy(loadSnapGallery);
const loadScan = () => import('@/screens/Scan');
const Scan = lazy(loadScan);
const loadVoice = () => import('@/screens/Voice');
const Voice = lazy(loadVoice);
const loadLabel = () => import('@/screens/Label');
const Label = lazy(loadLabel);
const loadQuickAdd = () => import('@/screens/QuickAdd');
const QuickAdd = lazy(loadQuickAdd);
const loadNutrientGoals = () => import('@/screens/NutrientGoals');
const NutrientGoals = lazy(loadNutrientGoals);
const loadSources = () => import('@/screens/Sources');
const Sources = lazy(loadSources);
const loadCalorieCalculator = () => import('@/screens/CalorieCalculator');
const CalorieCalculator = lazy(loadCalorieCalculator);

/** Every lazy screen, warmed in the background once the app is up. */
const LAZY_LOADERS = [
  loadSettings,
  loadCalendarScreen,
  loadMacroBreakdown,
  loadMicroBreakdown,
  loadFoodEditor,
  loadImportHealth,
  loadGlobalSearch,
  loadMicros,
  loadRecipeBuilder,
  loadStreaks,
  loadPlans,
  loadCoach,
  loadMealScore,
  loadWater,
  loadSleep,
  loadWeight,
  loadWorkout,
  loadSteps,
  loadFasting,
  loadGlucose,
  loadExerciseDetail,
  loadSnap,
  loadSnapGallery,
  loadScan,
  loadVoice,
  loadLabel,
  loadQuickAdd,
  loadNutrientGoals,
  loadSources,
  loadCalorieCalculator,
];

/** Routes that own the full viewport — no bottom nav, no page padding. */
const FULLSCREEN = [
  '/snap',
  '/scan',
  '/label',
  '/voice',
  '/coach',
  '/onboarding',
  '/log',
  '/search',
  '/find',
  '/quick',
  // Sticky Save bar of its own, like the food editor.
  '/settings/nutrients',
  // Has its own sticky action bar; the bottom nav would sit on top of it and
  // swallow the taps on Save. Prefix, so it covers /food/new and
  // /food/:id/edit alike — the matcher appends the slash itself.
  '/food',
];

export default function App() {
  const { ready, profile, settings, init } = useApp();
  const location = useLocation();
  useTheme(settings.theme);
  useTypography(settings.fontFamily, settings.fontSize);
  useDayRollover();
  useAppBadge();

  // Ask for persistent storage once there is something worth keeping. Silent
  // in Chrome and Safari; Firefox asks once and remembers. See lib/storage.ts.
  const onboardedNow = ready && Boolean(profile) && settings.onboardingDone;
  useEffect(() => {
    if (onboardedNow) void requestPersistence();
  }, [onboardedNow]);

  // Weekly adaptive re-measure, when switched on. Skips quietly when the data
  // is thin or the figure looks off — Settings shows why.
  useEffect(() => {
    if (!onboardedNow) return;
    const { profile: p, settings: s } = useApp.getState();
    if (!adaptiveDue(p, s) || !p) return;
    void (async () => {
      const result = await measureMaintenance(p, s);
      if (!result.ok || result.unusual) return;
      const next = await saveProfile({ adaptiveTdee: result.tdee, adaptiveAt: Date.now() });
      await useApp.getState().refreshProfile();
      if (next.targets.kcal !== p.targets.kcal) {
        useApp.getState().showToast({
          message: `Calorie target updated to ${formatEnergy(next.targets.kcal, s.energyUnit ?? 'kcal')} from your last 4 weeks`,
        });
      }
    })();
  }, [onboardedNow]);

  useEffect(() => {
    void init();
  }, [init]);

  // Fetch the rest of the app in the background once launch has settled, so
  // later navigations are instant rather than flashing the boot skeleton.
  useEffect(() => {
    if (ready) prefetchWhenIdle(LAZY_LOADERS);
  }, [ready]);

  // Remember which path sits at each history depth, for PageHeader's Back.
  useEffect(() => {
    recordEntry(location.pathname);
  }, [location]);

  // Reset scroll between screens; without this a deep-scrolled Diet view
  // carries its offset into the next screen. Instant rather than smooth: the
  // incoming screen is already animating in, and a smooth scroll racing that
  // slide is what makes a transition read as two separate movements.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  // Screen-transition direction. Moving right along the bottom-nav order
  // slides the incoming screen in from the right, moving left from the left.
  // Everything else — a drill-down into a tracker, an editor, a route that is
  // not a tab — fades up instead, rather than implying a sideways step the
  // navigation didn't take.
  //
  // Resolved during render, not in an effect: the class has to be on the
  // element in the same commit that gives it its new key, or the animation is
  // already a frame late. It is then held until the path changes again — a
  // re-render from anything else (a toast, a settings write) must not swap the
  // class mid-flight, which would restart the animation as a different one.
  // Re-running this on the same path is a no-op, so StrictMode's double render
  // produces the same result.
  //
  // Off the tab bar, direction follows the history stack instead: a push
  // (going deeper) enters from the right, a pop (Back, the browser button, an
  // edge swipe) from the left, and a replace fades up.
  const prevPath = useRef(location.pathname);
  const prevIdx = useRef(historyIdx());
  const routeClass = useRef('animate-route-in');
  if (prevPath.current !== location.pathname) {
    const direction = routeDirection(prevPath.current, location.pathname, NAV_ORDER);
    const idx = historyIdx();
    const depth = depthDirection(prevIdx.current, idx, location.state);
    routeClass.current =
      direction === 'right'
        ? 'animate-route-right'
        : direction === 'left'
          ? 'animate-route-left'
          : depth === 'push'
            ? 'animate-route-push'
            : depth === 'pop'
              ? 'animate-route-pop'
              : 'animate-route-in';
    prevPath.current = location.pathname;
    prevIdx.current = idx;
  }

  if (!ready) return <BootSkeleton />;

  const onboarded = Boolean(profile) && settings.onboardingDone;
  if (!onboarded && location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />;
  }

  const fullscreen = FULLSCREEN.some(
    (p) => location.pathname === p || location.pathname.startsWith(`${p}/`),
  );

  return (
    // Motion's feature set is loaded once here and every animated component
    // uses the slim `m.*` elements. `domAnimation` rather than `domMax`: the
    // extra is drag and layout animation, which nothing uses, at ~14 KB gzip.
    // `reducedMotion="user"` makes Motion honour the same OS setting the
    // global CSS rule does.
    <LazyMotion features={domAnimation} strict>
    <MotionConfig reducedMotion="user">
    <div className="mx-auto min-h-dvh w-full shell-w">
      <main className={fullscreen ? '' : 'pb-28'}>
        {/*
          Keyed on the path so each screen replays its entrance. React Router
          already swaps the route component underneath; the key just gives the
          wrapper a new identity so the CSS animation restarts. Chosen over the
          View Transitions API because a transition has to wrap the DOM change
          itself, and by the time an effect could call it React has committed —
          and this way Safari and Firefox get the same motion as Chrome.
        */}
        <Suspense fallback={<BootSkeleton />}>
          {/*
            will-change is set for the transition and dropped on animationend
            rather than left in the stylesheet: a screen sits mounted long
            after its entrance finished, and a permanent hint would have every
            idle screen holding a compositor layer it no longer needs. The
            target check ignores stagger animations bubbling up from rows.
          */}
          <div
            key={location.pathname}
            className={routeClass.current}
            style={{ willChange: 'transform, opacity' }}
            onAnimationEnd={(e) => {
              if (e.target === e.currentTarget) e.currentTarget.style.willChange = 'auto';
            }}
          >
          <Routes>
            <Route path="/onboarding" element={<Onboarding />} />
            <Route path="/" element={<Home />} />
            <Route path="/diet" element={<Diet />} />
            <Route path="/micros" element={<Micros />} />
            <Route path="/calendar" element={<CalendarScreen />} />
            <Route path="/macro/:key" element={<MacroBreakdown />} />
            <Route path="/micro/:id" element={<MicroBreakdown />} />
            <Route path="/import/health" element={<ImportHealth />} />
            <Route path="/find" element={<GlobalSearch />} />
            <Route path="/food/recipe" element={<RecipeBuilder />} />
            <Route path="/food/new" element={<FoodEditor />} />
            <Route path="/food/:id/edit" element={<FoodEditor />} />
            <Route path="/log" element={<LogSheet />} />
            <Route path="/search" element={<Search />} />
            <Route path="/snap" element={<Snap />} />
            <Route path="/snap/gallery" element={<SnapGallery />} />
            <Route path="/scan" element={<Scan />} />
            <Route path="/label" element={<Label />} />
            <Route path="/voice" element={<Voice />} />
            <Route path="/meal/:id" element={<MealScore />} />
            <Route path="/coach" element={<Coach />} />
            <Route path="/plans" element={<Plans />} />
            <Route path="/streaks" element={<Streaks />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/settings/nutrients" element={<NutrientGoals />} />
            <Route path="/sources" element={<Sources />} />
            <Route path="/quick" element={<QuickAdd />} />
            <Route path="/tools/calories" element={<CalorieCalculator />} />
            <Route path="/trackers/water" element={<Water />} />
            <Route path="/trackers/sleep" element={<Sleep />} />
            <Route path="/trackers/weight" element={<Weight />} />
            <Route path="/trackers/workout" element={<Workout />} />
            <Route path="/trackers/steps" element={<Steps />} />
            <Route path="/trackers/fasting" element={<Fasting />} />
            <Route path="/trackers/glucose" element={<Glucose />} />
            <Route path="/exercise/:id" element={<ExerciseDetail />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </div>
        </Suspense>
      </main>

      <Toast />
      <ConfirmDialog />
      {onboarded && <GoalWatcher />}
      {!fullscreen && <BottomNav />}
      {settings.showFps && <FpsMeter />}
    </div>
    </MotionConfig>
    </LazyMotion>
  );
}

function BootSkeleton() {
  return (
    <div className="mx-auto w-full shell-w space-y-3 px-4 pt-safe">
      <div className="flex items-center gap-2 pt-3">
        <Skeleton className="h-9 w-9 rounded-full" />
        <div className="flex-1" />
        <Skeleton className="h-8 w-24 rounded-full" />
      </div>
      <Skeleton className="h-28 w-full rounded-2xl" />
      <Skeleton className="h-36 w-full rounded-2xl" />
      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-20 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
