# The math, explained

Every number the calculator shows, how it is computed, and why. Part 1 is what the code does today
(`src/core/calc.ts`, `src/core/deals.ts`). Part 2 is the improvement plan for Best deals, with the
reasoning from other markets. Formulas use plain notation; each section ends with the code that runs it.
Which of these pricing pieces six months of market history actually supports is tested in [STUDY.md](STUDY.md).

---

## Part 1 — What the code does today

### 1. Recipes

A recipe says, per craft: `rawN` raw units, `lowN` units of the refined material one tier below,
and `amount` units made. Everything else works **per output unit**:

```
rawQ = rawN / amount        lowQ = lowN / amount
```

| Item | rawN | lowN | amount | rawQ | lowQ |
|---|---|---|---|---|---|
| T4 Steel Bar | 2 Iron Ore | 1 Bronze Bar | 1 | 2 | 1 |
| T5 Titanium Steel Bar | 3 | 1 | 1 | 3 | 1 |
| T4.2 stone (Rare Travertine) | 2 | 4 Sandstone Block | 4 plain blocks | 0.5 | 1 |

Enchanted stone is the odd one: it makes 2, 4 or 8 **plain** blocks per craft, so it needs a quarter
of the raw per block at .2. Recipes come from the game files (`scripts/build-data.ts`).
→ `recipe` data in `src/data/items.json`, used in `economics()`.

### 2. Resource return rate (RRR)

The game does not add return percentages. It adds **production bonus** points, then converts:

```
PB  = 18 (any city) + 40 (the resource's own city) + 59 (focus) + daily bonus (0, 10 or 20)
RRR = 1 − 1 / (1 + PB/100)        (same as PB / (100 + PB))
```

| Situation | PB | RRR |
|---|---|---|
| Any city, no focus | 18 | 15.3% |
| Any city, focus | 77 | 43.5% |
| Bonus city, no focus | 58 | 36.7% |
| Bonus city, focus | 117 | 53.9% |
| Bonus city, +10% daily, focus | 127 | 55.9% |

So adding bonuses has diminishing returns: each point is worth less the higher you already are.
→ `economics()`, the `pb` and `rrr` lines.

### 3. Refining in rounds (why you buy less than recipe × quantity)

The station needs the full recipe for what you queue, then hands back RRR of the materials.
You queue the returns again, and again. If you start with `S0` recipe sets:

```
round k makes  S0 × RRR^k  sets
total made   = S0 × (1 + RRR + RRR² + …) = S0 / (1 − RRR)
```

So to make `Q` units you buy only `Q × (1 − RRR)` sets. That is `used` in the code. The number of
rounds until less than one set is left solves `S0 × RRR^k < 1`:

```
k = ceil( ln(S0) / ln(1/RRR) )
```

Example: 4,955 sets at 40.5% RRR → ln(4955)/ln(2.47) ≈ 9.4 → about 10 rounds.
→ `batch()` (`used`), `rounds()`.

### 4. Station fee

Each crafted unit consumes nutrition equal to `item value × 0.1125`. The station charges its usage fee
per 100 nutrition:

```
fee per unit = itemValue × 0.1125 × usageFee / 100
```

Example: T4 Steel Bar, item value 16, fee 960 → 16 × 0.1125 × 9.6 = 17.28 per bar (1,728 per 100,
matching the guide's screenshot). On cheap tiers this is a large share of the margin.
→ `economics()`, `fee`.

### 5. Market fees

```
sellCut = salesTax (4% premium, 8% without) + 2.5% if you place a sell order
net     = sellPrice × (1 − sellCut)            what you receive per unit
buy fee = +2.5% on top of the price when you place a buy order
```

An instant sale still pays the sales tax; only the 2.5% setup fee is skipped.
→ `economics()`, `sellCut`, `net`, `rawFee`/`lowFee`.

### 6. Cost, profit and break-even per unit

```
matGross = rawQ × rawPrice × (1 + rawFee) + lowQ × lowPrice × (1 + lowFee)   materials before returns
costN    = matGross × (1 − RRR_noFocus) + fee
costF    = matGross × (1 − RRR_focus)   + fee
profit/unit = net − cost
break-even sell price = ceil( cost / (1 − sellCut) )
```

Worked example (the guide's Steel Bars): ore 150, bronze 100, sell 250, Thetford, fee 960, premium sell order.
matGross = 2×150 + 100 = 400. costN = 400 × 0.633 + 17.28 = 270.45. net = 250 × 0.935 = 233.75.
Profit −36.7 per bar without focus; with focus costF = 400 × 0.461 + 17.28 = 201.6 → +32.1.
Break-even: 290 without focus, 216 with. These numbers are a test in `tests/core.test.ts`.

### 7. Focus

```
focus per unit = baseFocus / amount × (1 − specReduction%)
units your focus covers = floor(focusAvailable / focusPerUnit)
extra silver per focus point = (costN − costF) / focusPerUnit
```

The last line tells you where focus is worth spending: the item where one point of focus saves the most.
A batch uses focus on its first units while it lasts; the rest are counted without it.
→ `economics()` (`focusU`, `focusQty`), `batch()` (`fq`, `nq`).

### 8. How many units the budget buys

Focused units are cheaper, so the budget goes to them first:

```
if budget ≤ focusQty × costF:  qty = floor(budget / costF)
else:                          qty = focusQty + floor((budget − focusQty × costF) / costN)
```
→ `affordable()`.

### 9. Prices: what `quote()` does

For one item, city and side (you buy / you sell):

1. A price you typed always wins.
2. Otherwise read the live order: lowest sell order if you buy instantly or sell by sell order; highest
   buy order if you place a buy order or sell instantly.
3. **No live order:** if you place your own order, use the 7-day average (`avgFallback`); an instant trade
   with nobody on the other side has no price at all.
4. **Trust**, decided on the price as read, before any size adjustment (`inLine()`): within
   `max(3 × 1.4826 × MAD, 10% × avg7)` of the 7-day average price, MAD being that of the 28-day daily prices.
   1.4826 × MAD estimates a standard deviation, so this is "within 3 standard deviations", but robust to odd
   days. The band is centred on the 7-day average, not the 28-day median, because the median lags a market
   that has moved (docs/STUDY.md §2). With the Safe basis an untrusted price is replaced by the 7-day average.
5. **A sell order starts no higher than the 7-day average** (`capped`). The lowest ask is only where the
   cheapest seller is waiting, not where the item trades; on a volatile item it can pass step 4 and still sit
   well above the trades. The 7-day average is the anchor with the least bias after a move (docs/STUDY.md §1).
   The cap is never below the top buy order, when that order is in line: you could sell to it right now.
   Instant sales (to buy orders) are not capped.

Batch size doesn't move the price. A square-root impact model was tried (Part 2 A) and dropped: daily history
shows no sign of it, and its volatility input blew up on single odd days (docs/STUDY.md §4). Big batches are
handled by sizing instead: never more than your share of what the market trades (§11).

History behind it (`mergeHistory()`): 28 days, summed over qualities per day. Kept per item and city:
units per day and average price (last 7 full days), days traded (of 7), and median and MAD of daily prices
(last 28 days).

### 10. Hauling

```
capacity per trip = maxLoad × (1.3 with Pork Pie) × (1.3 if overload allowed) − gear weight
trips = ceil(kg / capacity)        (1 per leg if max load is not set)
```

Cities form a safe-zone ring: Fort Sterling – Lymhurst – Bridgewatch – Martlock – Thetford – Fort Sterling.
Steps between two cities = the shorter way around (1 neighbors, 2 far side). Caerleon and Brecilien are off the ring.

```
loaded minutes per step = stepMin × (1.25 if overloaded: 80% speed)
hours = trips × steps × (loaded step + return step) / 60        return step = 0 with Travel Planner
Pork Pies per loaded leg = ceil((leg minutes + 5) / 30)          a pie lasts 30 min; 5 min to load up
```

Harvester backpack: raw of that type, up to its tier, weighs 30% less. Weights come from the game files.
→ `capacity()`, `haul()`.

### 11. Best deals

For every recipe, refining in its bonus city, try every buy city × sell city on the ring (25 routes). Skip
routes with an untrusted price, or an output market that traded on fewer than 5 of the last 7 days (also the
inputs when you buy with buy orders). The most you could sell is `qmax = min(affordable, share × dailyVolume ×
daysYouWait)`, and the batch is that big. Pork Pies and Travel Planner costs are subtracted; if they push the
batch over your budget, it is shrunk in proportion until it fits (`withinBudget()`). Each recipe keeps its best
route, ranked by total profit, silver per hour = profit / (0.25 h + hauling hours), or return per day:

```
days to sell = qty / (share × dailyVolume)        days to fill buy orders: the same, on the inputs
cycle        = fill days + hauling + 15 min + days to sell
return/day   = profit / max(invested, budget) / max(cycle, 1 day)
```

### 12. Buy here

You stand in city C. For each recipe whose raw material trades in C, refine in its bonus city, try each sell city:

```
keep     = 1 − RRR_noFocus
maxPrice = ( net × (1 − minMargin) − fee − lowQ × lowPrice × (1 + lowFee) × keep ) / ( rawQ × 1.025 × keep )
order    = top buy order + 1      (or the 7-day average if the top order is stale or below half of it)
skip if order > maxPrice          (the queue is already above your limit: it would never fill)
qty      = min(affordable, one load home, what your share fills in C and sells at the destination in the days you wait)
fill time ≈ raw units / (share × raw daily volume) × 24 h
```

Priced at that size, the batch is shrunk to your budget the same way as in Best deals.
`maxPrice` comes from requiring `profit/unit ≥ minMargin × net` and solving for the raw price. Ranked by profit per trip.

---

## Part 2 — How to find deals that actually work

The failure to avoid: a huge margin on something that trades 5 a day, or a margin that exists only because
one person left one odd order. Other markets solved the same problem.

**What others do.** EVE Online trading scanners rank by margin after fees × volume (ISK per day), and filter
liquidity by how *often* an item trades, not just how many units. RuneScape flippers say volume matters as
much as margin, cap how much they buy of each item, and spread money across several items. Finance models
the cost of trading a large order with the square-root impact law. Retail measures profit per unit of
money tied up in stock (GMROI) and how fast stock sells (sell-through).

### A. Price impact that always goes against you

*Implemented, then dropped after the backtest (docs/STUDY.md §4): kept here as the reasoning that was tested.*

Start from the live price you would actually hit (the touch) and move it **adversely**:

```
buying  q units: p(q) = ask × (1 + Y × σ × sqrt(q / V))
selling q units: p(q) = bid × (1 − Y × σ × sqrt(q / V))
```

- `V` = units traded per day; `q / V` = your share of a day.
- `σ` = daily volatility: the standard deviation of day-to-day changes in log price,
  `σ = stdev( ln(avg_d / avg_{d−1}) )` over 14–28 days of the history endpoint.
- `Y` ≈ 1 (a constant of order one in the literature; calibrate if trades show otherwise).
- Square root, not linear: the first units are cheap, and each additional block costs a bit more.

Example: ask 145, σ = 4%, buying 50% of a day: 145 × (1 + 0.04 × 0.707) = 149.1 per unit.

### B. A robust reference price and outlier rule

Use the **median** of the daily average prices (14–28 days) instead of a 7-day mean, and the median
absolute deviation (MAD) to measure "normal" spread:

```
med = median(daily avg)       MAD = median(|daily avg − med|)
a live price is an outlier if |p − med| > 3 × 1.4826 × MAD
```

One manipulated day cannot move a median; a fixed ±30% band is too loose for stable items and too tight
for volatile ones. Also lower trust with age: a 20-hour-old top order may be gone.

### C. Time to sell, and profit per day of capital

You are not the only seller. Assume you can take a share `α` of daily volume (finance uses 5–20%; start at 15%):

```
days to sell = q / (α × V)
days to fill a buy order ≈ rawUnits / (α_buy × V_raw)
capital-days = invest × (days to fill + travel + days to sell)
return per day = profit / capital-days          (the GMROI idea: profit per silver per day tied up)
```

A 40% margin that takes 10 days to sell earns less per day than a 10% margin that sells in one.

### D. The best quantity, not the biggest one

*Only meaningful with A; dropped with it.*

With impact, profit is no longer linear in q. Let `m` = margin per unit at small size and
`c` = how fast impact eats it (`c ≈ Y × σ × (ask + bid) / sqrt(V)` combining both sides):

```
profit(q) = m × q − c × q^1.5
d/dq = m − 1.5 × c × sqrt(q) = 0   →   q* = (2m / 3c)²
```

Beyond `q*`, buying more *lowers* total profit. The suggested quantity becomes
`min(q*, budget, carry, α × V × days you're willing to wait)`.

### E. Liquidity you can rely on

Prefer items that trade on at least 5 of the last 7 days, and penalize volume that comes in bursts
(coefficient of variation of daily volume = stdev / mean; high means "10,000 one day, zero the rest").

### F. A plan across several items instead of a top 3

Each deal's profit curve is concave (D), so the best use of a budget is usually several items. Allocate
greedily by marginal return: give the next chunk of silver to whichever item earns the most for that chunk,
until the budget runs out or every item hits its `q*`. This is how flippers spread money across slots.

### G. A confidence score per deal

Combine, for example as a product of 0–1 factors: price age, days traded out of 7, spread, volatility,
your share of daily volume, and whether the live price passed the outlier rule. Show it as high / medium /
low next to the profit, and optionally rank by `profit × confidence`.

### H. Status

Done: B (outlier test, now centred on the 7-day average), C (share of volume, days to sell, return per day),
E (traded on 5 of 7 days), and the instant-trade fallback fix. Tried and dropped after the backtest
(docs/STUDY.md): A (square-root impact) and D (best size under impact). Open: F (spreading the budget over
several items) and G (a confidence score per deal).

## References

- Square-root impact law: Bouchaud et al., [arXiv 1412.2152](https://arxiv.org/pdf/1412.2152);
  linear-to-square-root crossover, [arXiv 1811.05230](https://arxiv.org/pdf/1811.05230);
  [arXiv 2311.18283](https://arxiv.org/pdf/2311.18283).
- EVE Online trading tools ranking by margin × volume and filtering by trade frequency:
  [EVE forums](https://forums.eveonline.com/t/free-market-tools-ive-been-building-solo-arbitrage-that-walks-real-order-book-depth-pi-schematics-with-isk-hour/518281.md).
- RuneScape flipping practice (volume as important as margin, diversify): [GE Tracker](https://ge-tracker.com).
- GMROI and sell-through: [Shopify](https://www.shopify.com/blog/gmroi).
- Refining worked example: [Albion Online Grind refining guide](https://albiononlinegrind.com/guides/refining-guide).
