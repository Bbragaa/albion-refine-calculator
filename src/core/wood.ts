// Wood refining facts from the game files: logs plus the plank one tier down make a plank.
// Item ids follow the Albion Online Data Project format (T5_PLANKS_LEVEL1@1) so typed prices keep stable keys.

export type Lang = 'en' | 'pt';

/** One plank recipe, per craft (each craft makes one plank). */
export interface Recipe {
  t: number;          // tier
  e: number;          // enchantment
  raw: string;        // logs
  rawN: number;       // logs per craft
  low: string | null; // plank one tier down (none for T2)
  lowN: number;
  out: string;        // the plank you make
  focus: number;      // base focus per craft, before specialization
  value: number;      // item value of one plank: drives the station fee
}

const LOGS_PER_CRAFT: Record<number, number> = { 2: 1, 3: 2, 4: 2, 5: 3, 6: 4, 7: 5, 8: 5 };
/** Base focus per craft depends only on tier + enchantment (wiki "Crafting Focus": 18 for T2 … 4,714 for T8.4). */
const BASE_FOCUS = [0, 0, 18, 31, 54, 94, 164, 287, 503, 880, 1539, 2694, 4714];

const id = (kind: 'WOOD' | 'PLANKS', t: number, e: number) => `T${t}_${kind}${e ? `_LEVEL${e}@${e}` : ''}`;

/** T2, T3, then T4–T8 at .0–.4. Enchanted planks use the same enchantment one tier down; T3 has none, so T4.x uses plain T3. */
export const RECIPES: Recipe[] = [2, 3, 4, 5, 6, 7, 8].flatMap(t => (t < 4 ? [0] : [0, 1, 2, 3, 4]).map(e => ({
  t, e,
  raw: id('WOOD', t, e), rawN: LOGS_PER_CRAFT[t],
  low: t > 2 ? id('PLANKS', t - 1, t > 4 ? e : 0) : null, lowN: t > 2 ? 1 : 0,
  out: id('PLANKS', t, e),
  focus: BASE_FOCUS[t + e], value: 2 ** (t + e),
})));

export const findRecipe = (t: number, e: number) => RECIPES.find(r => r.t === t && r.e === e);

/** Tiers with a wood refining specialization node on the Destiny Board. */
export const SPEC_TIERS = [4, 5, 6, 7, 8];
export type Spec = Record<number, number>;   // level 0–100 per tier

/**
 * Focus cost efficiency for refining a tier: 250 per level of that tier's node, plus 30 per level of every
 * T4–T8 node (all at 100 = 40,000, the wiki's maximum for T4–T8 refining). T2–T3 have no node.
 */
export function focusEfficiency(t: number, spec: Spec) {
  if (!SPEC_TIERS.includes(t)) return 0;
  const lvl = (x: number) => Math.min(Math.max(spec[x] || 0, 0), 100);
  return 250 * lvl(t) + 30 * SPEC_TIERS.reduce((a, x) => a + lvl(x), 0);
}

/** Focus per plank: the base cost halves for every 10,000 focus cost efficiency (wiki "Crafting Focus"). */
export const focusPerPlank = (r: Recipe, spec: Spec) => r.focus * 0.5 ** (focusEfficiency(r.t, spec) / 10000);

const WOODS: [string, string][] = [   // T2 … T8: [English, Portuguese]
  ['Birch', 'Bétula'], ['Chestnut', 'Castanheira'], ['Pine', 'Pinho'], ['Cedar', 'Cedro'],
  ['Bloodoak', 'Carvalho-sangue'], ['Ashenbark', 'Freixo'], ['Whitewood', 'Pau-branco'],
];
const EN_RARITY = ['', 'Uncommon ', 'Rare ', 'Exceptional ', 'Pristine '];
const PT_RARITY = { WOOD: ['', ' Incomuns', ' Raros', ' Excepcionais', ' Prístinos'], PLANKS: ['', ' Incomuns', ' Raras', ' Excepcionais', ' Prístinas'] };

/** "Uncommon Cedar Planks" / "Tábuas de Cedro Incomuns" for an id made by this file. */
export function nameOf(itemId: string, lang: Lang) {
  const m = /^T(\d)_(WOOD|PLANKS)(?:_LEVEL(\d))?/.exec(itemId);
  if (!m) return itemId;
  const t = +m[1], kind = m[2] as 'WOOD' | 'PLANKS', e = +(m[3] ?? 0), [en, pt] = WOODS[t - 2];
  return lang === 'pt'
    ? `${kind === 'WOOD' ? 'Troncos' : 'Tábuas'} de ${pt}${PT_RARITY[kind][e]}`
    : `${EN_RARITY[e]}${en} ${kind === 'WOOD' ? 'Logs' : 'Planks'}`;
}

/** "T4.1" style label. */
export const tierLabel = (t: number, e: number) => 'T' + t + (e ? '.' + e : '');
