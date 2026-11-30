# The math, explained

Every number the calculator shows, how it is computed, and why. Formulas use plain notation; each section
ends with the code that runs it (`src/core/calc.ts`, `src/core/wood.ts`).

### 1. Recipes

Each craft makes one plank from logs of its tier plus one plank of the tier below. Enchanted planks use
logs and planks of the same enchantment; T3 has no enchantments, so every T4.x uses plain Chestnut Planks.

| Tier | Logs per plank | Plank below | Base focus .0 / .1 / .2 / .3 / .4 |
|---|---|---|---|
| T2 Birch | 1 | none | 18 |
| T3 Chestnut | 2 | 1 Birch | 31 |
| T4 Pine | 2 | 1 Chestnut | 54 / 94 / 164 / 287 / 503 |
| T5 Cedar | 3 | 1 Pine | 94 / 164 / 287 / 503 / 880 |
| T6 Bloodoak | 4 | 1 Cedar | 164 / 287 / 503 / 880 / 1,539 |
| T7 Ashenbark | 5 | 1 Bloodoak | 287 / 503 / 880 / 1,539 / 2,694 |
| T8 Whitewood | 5 | 1 Ashenbark | 503 / 880 / 1,539 / 2,694 / 4,714 |

The item value of a plank is `2^(tier + enchantment)` (T4 = 16, T5.1 = 64). Base focus depends only on
tier + enchantment, which is why the columns shift by one. Values come from the game files and the
official wiki's "Crafting Focus" table.
→ `RECIPES` in `src/core/wood.ts`.

### 2. Resource return rate (RRR)

The game does not add return percentages. It adds **production bonus** points, then converts:

```
PB  = 18 (any city) + 40 (Fort Sterling, wood's city) + 59 (focus) + daily bonus (0, 10 or 20)
RRR = 1 − 1 / (1 + PB/100)        (same as PB / (100 + PB))
```

| Situation | PB | RRR |
|---|---|---|
| Any city, no focus | 18 | 15.3% |
| Any city, focus | 77 | 43.5% |
| Fort Sterling, no focus | 58 | 36.7% |
| Fort Sterling, focus | 117 | 53.9% |
| Fort Sterling, +10% daily, focus | 127 | 55.9% |

Adding bonuses has diminishing returns: each point is worth less the higher you already are.
→ `unit()`, the `pb` and `rrr` lines.

### 3. Refining in rounds (why you buy less than recipe × quantity)

The station needs the full recipe for what you queue, then hands back RRR of the materials. You queue the
returns again, and again. If you start with `S0` recipe sets:

```
round k makes  S0 × RRR^k  sets
total made   = S0 × (1 + RRR + RRR² + …) = S0 / (1 − RRR)
```

So to make `Q` planks you buy only `Q × (1 − RRR)` sets. That is `used` in the code. The number of rounds
until less than one set is left solves `S0 × RRR^k < 1`:

```
k = ceil( ln(S0) / ln(1/RRR) )
```

Example: 4,955 sets at 40.5% RRR → ln(4955)/ln(2.47) ≈ 9.4 → about 10 rounds.
→ `batch()` (`used`), `rounds()`.

### 4. Station fee

Each plank consumes nutrition equal to `item value × 0.1125`. The station charges its usage fee per 100
nutrition:

```
fee per plank = itemValue × 0.1125 × usageFee / 100
```

Example: T4 Pine Planks, item value 16, fee 960 → 16 × 0.1125 × 9.6 = 17.28 per plank (1,728 per 100). On
cheap tiers this is a large share of the margin.
→ `unit()`, `fee`.

### 5. Market fees

```
sellCut = salesTax (4% premium, 8% without) + 2.5% if you place a sell order
net     = sellPrice × (1 − sellCut)            what you receive per plank
buy fee = +2.5% on top of the price when you place buy orders for the logs and planks
```

An instant sale still pays the sales tax; only the 2.5% setup fee is skipped.
→ `unit()`, `sellCut`, `net`, `buyFee`.

### 6. Cost, profit and break-even per plank

```
matGross = (logsPerPlank × logPrice + 1 × lowerPlankPrice) × (1 + buyFee)   materials before returns
costN    = matGross × (1 − RRR_noFocus) + fee
costF    = matGross × (1 − RRR_focus)   + fee
profit per plank = net − cost
break-even sell price = ceil( cost / (1 − sellCut) )
```

Worked example (the guide's Steel Bar example uses the same recipe shape as T4 Pine Planks): logs 150,
Chestnut Planks 100, sell 250, Fort Sterling, fee 960, premium sell order. matGross = 2×150 + 100 = 400.
costN = 400 × 0.633 + 17.28 = 270.45. net = 250 × 0.935 = 233.75. Profit −36.7 per plank without focus;
with focus costF = 400 × 0.461 + 17.28 = 201.6 → +32.1. Break-even: 290 without focus, 216 with. These
numbers are a test in `tests/core.test.ts`.

### 7. Focus and specialization

Each level of a wood refining node on the Destiny Board adds **focus cost efficiency** (FCE):

```
FCE for tier t (T4–T8) = 250 × level(t) + 30 × (level(T4) + level(T5) + … + level(T8))
focus per plank        = baseFocus × 0.5^(FCE / 10,000)
```

The cost halves every 10,000 FCE. With every node at 100, FCE = 25,000 + 15,000 = 40,000, a sixteenth of
the base cost: the wiki's stated maximum for T4–T8 refining. T2–T3 have no node and use the base cost.
You can check the result against the focus cost the station shows.

Example: T5 at 100, the rest at 0 → FCE = 25,000 + 3,000 = 28,000 → Cedar Planks cost 94 × 0.5^2.8 ≈ 13.5
focus instead of 94.

```
planks your focus covers     = floor(focusAvailable / focusPerPlank)
extra silver per focus point = (costN − costF) / focusPerPlank
```

The last line tells you where focus is worth spending. A batch uses focus on its first planks while it lasts;
the rest are counted without it.
→ `focusEfficiency()`, `focusPerPlank()` in `src/core/wood.ts`; `unit()` (`focusU`, `focusQty`),
`batch()` (`fq`, `nq`).

### 8. Prices

The calculator uses only the prices you type, saved per item and per side (buy or sell) in your browser.
The Pine Plank you type as an input for Cedar is the same "buy" price you see when you pick Pine as an input
again; the price you sell Pine Planks at is kept apart.
→ `quote()`, `priceKey()`.

## References

- Return rate, station fee and the Steel Bar worked example: Albion Online Grind,
  [refining guide](https://albiononlinegrind.com/guides/refining-guide).
- Base focus costs and "halved for every 10,000 focus cost efficiency": the official wiki,
  [Crafting Focus](https://wiki.albiononline.com/wiki/Crafting_Focus).
