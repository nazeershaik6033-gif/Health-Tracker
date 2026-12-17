import { useApp } from '@/stores/useApp';
import { formatEnergy } from './energy';
import { formatPortion } from './nutrition';
import type { MealItem } from '@/types';

/**
 * The second line of a food toast: "35 kcal · 1 cup".
 *
 * A toast that only says "Chai added" leaves the user to go and check how
 * much was logged; the numbers are what they'd check. Reads the energy unit
 * from the store rather than a hook, because toasts are raised from async
 * handlers, not while rendering.
 */
export function itemDetail(item: Pick<MealItem, 'qty' | 'servingLabel' | 'nutrients'>): string {
  const unit = useApp.getState().settings.energyUnit ?? 'kcal';
  return `${formatEnergy(item.nutrients.kcal, unit)} · ${formatPortion(item.qty, item.servingLabel)}`;
}
