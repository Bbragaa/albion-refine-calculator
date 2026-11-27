// Regenerates src/data/items.json from the game files that ao-data publishes (github.com/ao-data/ao-bin-dumps):
// refining recipes, item values, base focus, weights, and item names in English and Brazilian Portuguese.
// Run: node scripts/build-data.ts
import { writeFileSync } from 'node:fs';

const DUMPS = 'https://raw.githubusercontent.com/ao-data/ao-bin-dumps/master/';
const LINES: Record<string, [string, string]> = {
  ore: ['ORE', 'METALBAR'], wood: ['WOOD', 'PLANKS'], fiber: ['FIBER', 'CLOTH'], hide: ['HIDE', 'LEATHER'], rock: ['ROCK', 'STONEBLOCK'],
};

async function download(path: string): Promise<string> {
  const res = await fetch(DUMPS + path);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.text();
}
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(' ' + tag)?.[1];
const aodpId = (name: string) => name.replace(/_LEVEL(\d)$/, '_LEVEL$1@$1');   // T4_ORE_LEVEL1 → T4_ORE_LEVEL1@1

const xml = await download('items.xml');
const items = new Map<string, { head: string; body: string }>();
const wanted = /^T[1-8]_(ORE|METALBAR|WOOD|PLANKS|FIBER|CLOTH|HIDE|LEATHER|ROCK|STONEBLOCK)(_LEVEL\d)?$/;
for (const m of xml.matchAll(/<simpleitem\s([^>]*?)(?:\/>|>([\s\S]*?)<\/simpleitem>)/g)) {
  const name = attr(m[1], 'uniquename');
  if (name && wanted.test(name)) items.set(name, { head: m[1], body: m[2] ?? '' });
}

const recipes = [];
for (const [res, [rawBase, refBase]] of Object.entries(LINES)) {
  for (const [name, item] of items) {
    const out = new RegExp(`^T(\\d)_${refBase}(?:_LEVEL\\d)?$`).exec(name);
    if (!out) continue;
    const t = +out[1];
    for (const req of item.body.matchAll(/<craftingrequirements\s([^>]*)>([\s\S]*?)<\/craftingrequirements>/g)) {
      const parts = [...req[2].matchAll(/<craftresource\s([^>]*?)\/>/g)]
        .map(c => ({ name: attr(c[1], 'uniquename') ?? '', count: +(attr(c[1], 'count') ?? 0) }));
      if (parts.some(p => p.name.includes('FACTION'))) continue;   // faction-heart variant, not used yet
      const raw = parts.find(p => p.name.startsWith(`T${t}_${rawBase}`));
      const low = parts.find(p => p.name.startsWith(`T${t - 1}_${refBase}`));
      if (!raw) continue;
      recipes.push({
        res, t, e: +(/_LEVEL(\d)$/.exec(raw.name)?.[1] ?? 0),
        out: aodpId(name), amount: +(attr(req[1], 'amountcrafted') ?? 1),
        raw: aodpId(raw.name), rawN: raw.count,
        low: low ? aodpId(low.name) : null, lowN: low?.count ?? 0,
        focus: +(attr(req[1], 'craftingfocus') ?? 0),
        value: +(attr(item.head, 'itemvalue') ?? 0),
      });
    }
  }
}
recipes.sort((a, b) => a.res.localeCompare(b.res) || a.t - b.t || a.e - b.e);

const ids = new Set(recipes.flatMap(r => [r.raw, r.out, ...(r.low ? [r.low] : [])]));
const weights: Record<string, number> = {};
for (const id of ids) weights[id] = +(attr(items.get(id.replace(/@\d$/, ''))?.head ?? '', 'weight') ?? 0);

const localized: { UniqueName: string; LocalizedNames?: Record<string, string> }[] = JSON.parse(await download('formatted/items.json'));
const names: Record<string, [string, string]> = {};
for (const it of localized) {
  if (ids.has(it.UniqueName) && it.LocalizedNames) names[it.UniqueName] = [it.LocalizedNames['EN-US'], it.LocalizedNames['PT-BR']];
}

const missing = [...ids].filter(id => !names[id] || !weights[id]);
if (missing.length) throw new Error('No name or weight for: ' + missing.join(', '));

const data = { source: 'github.com/ao-data/ao-bin-dumps', recipes, weights, names };
writeFileSync(new URL('../src/data/items.json', import.meta.url), JSON.stringify(data, null, 1) + '\n');
console.log(`${recipes.length} recipes, ${ids.size} items`);
