// Static game facts: recipes, weights and names come from src/data/items.json (built by scripts/build-data.ts);
// city bonuses and the safe-zone ring are the few things the game files don't tell us.
import data from '../data/items.json' with { type: 'json' };

export type ResKey = 'ore' | 'wood' | 'fiber' | 'hide' | 'rock';
export type Lang = 'en' | 'pt';

/** One refining recipe as the game defines it, per craft. */
export interface Recipe {
  res: ResKey;
  t: number;          // tier
  e: number;          // enchantment of the raw input
  out: string;        // item ids use the Albion Online Data Project format (T4_ORE_LEVEL1@1)
  amount: number;     // units made per craft (enchanted stone makes 2, 4 or 8 plain blocks)
  raw: string;
  rawN: number;
  low: string | null; // refined input from the tier below
  lowN: number;
  focus: number;      // base focus per craft
  value: number;      // item value of one output unit (drives the station fee)
}

/** City that gives +40% production bonus for each resource line. */
export const BONUS_CITY: Record<ResKey, string> = {
  ore: 'Thetford', wood: 'Fort Sterling', fiber: 'Lymhurst', hide: 'Martlock', rock: 'Bridgewatch',
};
export const RES_KEYS = Object.keys(BONUS_CITY) as ResKey[];
export const CITIES = ['Bridgewatch', 'Caerleon', 'Fort Sterling', 'Lymhurst', 'Martlock', 'Thetford', 'Brecilien'];
/** Royal cities in safe-zone order; each borders the next and the last borders the first. */
export const RING = ['Fort Sterling', 'Lymhurst', 'Bridgewatch', 'Martlock', 'Thetford'];

/** City steps between two cities on the safe ring: 0 same city, 1 neighbors, 2 far side, null off the ring. */
export function steps(a: string, b: string): number | null {
  if (a === b) return 0;
  const i = RING.indexOf(a), j = RING.indexOf(b);
  if (i < 0 || j < 0) return null;
  return Math.min(Math.abs(i - j), RING.length - Math.abs(i - j));
}

export const RECIPES = data.recipes as Recipe[];
export const recipesOf = (res: ResKey) => RECIPES.filter(r => r.res === res);
export const findRecipe = (res: ResKey, t: number, e: number) => RECIPES.find(r => r.res === res && r.t === t && r.e === e);
export const ALL_IDS = [...new Set(RECIPES.flatMap(r => [r.raw, r.out, ...(r.low ? [r.low] : [])]))];

const WEIGHTS = data.weights as Record<string, number>;
const NAMES = data.names as Record<string, string[]>;   // [English, Portuguese]
export const weightOf = (id: string) => WEIGHTS[id] ?? 0;
export const nameOf = (id: string, lang: Lang) => NAMES[id]?.[lang === 'pt' ? 1 : 0] ?? id;
/** "T4.1" style label. */
export const tierLabel = (t: number, e: number) => 'T' + t + (e ? '.' + e : '');
