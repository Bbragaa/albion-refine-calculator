# Decisions

A running log of the non-obvious design decisions in this project and why they were
made — not a changelog of what changed, but of why. Newest first.

## 2026-11-30 — Back to a calculator: wood only, prices you type

**Decision:** the app is a wood refining calculator again. You pick a plank (T2–T8.4), type the prices of the
logs, the plank one tier down and the plank you sell, and it shows the profit with market fees, premium, focus
and your wood refining specialization (T4–T8 levels). Removed: Best deals, Buy here, live prices from the
Albion Online Data Project (and the hourly price snapshot), price history and trust checks, hauling, the other
four resources, city pickers, the game data pipeline (a 27-row table in `src/core/wood.ts` replaces it, checked
against the old generated data), the backtest and its study. Settings live on the same page as the calculator.

**Why:** the user now refines only wood and wants a simple, manual tool: "a calculator, period". The
deal-finding grew into live prices, statistics, sizing models and a backtest, and each layer added ways to be
wrong about a market the user can read in game in seconds. Typed prices make every number traceable.
Specialization levels replace the old "focus discount %": the game's rule is 250 focus cost efficiency per
level of the plank's own tier plus 30 per level of every T4–T8 node, and the cost halves every 10,000 (wiki
"Crafting Focus"; all nodes at 100 = 40,000, a sixteenth of the base). The removed code and the study stay in
the git history.

## 2026-11-28 — Best deals' big number is always the profit; the sort metric gets its own line

**Decision:** the large number on each Best deals card is always the total profit, the same number the
calculator shows when you open the deal. When sorted by silver per hour or return per day, a bold line under it
says "Ranked by …" with that value. This replaces the 2026-11-27 decision to make the big number follow the sort.

**Why:** sorted by hour, a same-city deal showed 8,002,761 in big type (its silver per hour, from 2.0M profit
over 15 minutes), and "Open in calculator" showed +2,000,690. Both were right, but it read as two different
profits. Keeping profit big and naming the ranking value right under it keeps the order readable, which was
the reason for the earlier decision.

## 2026-11-28 — No price impact model: batches are capped by your share of the market instead

**Decision:** removed the square-root impact (`marketImpact()`), the volatility it used (`sigma` in
`mergeHistory()`), the qty argument that threaded batch size into `quote()`, `pick()` and `unit()`, and Best
deals' search over batch sizes. A batch is priced at the live order whatever its size, and sized to
min(budget, share × daily volume × days you wait), then shrunk if Pork Pies and Travel Planners push it over
the budget.

**Why:** the backtest (docs/STUDY.md §4) found no sign of impact in daily data (ρ = 0.02 between a day's volume
and its price move), while at the batch cap the model took a 4.1% median haircut per side, more than the
anchor's own error. Its volatility input was the stdev of daily log changes, which one odd day inflated 3× or
more in 11% of observations; that is what made a Pine Planks buy 25% dearer. The volume cap already keeps
batches under half the real market 96.5% of the time. Without impact, profit grows with size, so the size
search had nothing left to find, and the calculator and Best deals price the same quantity the same way.

## 2026-11-28 — Prices are judged and capped against the 7-day average, not the 28-day median

**Decision:** `inLine()` centres its band on the 7-day average (the width still comes from the 28-day MAD,
never under ±10%), the Safe basis replaces an untrusted price with the 7-day average, and a sell order starts
no higher than max(7-day average, top buy order).

**Why:** the backtest on six months of history (docs/STUDY.md) found the 28-day median the worst anchor tested:
4.1% median error against 3.3% for the 7-day average, and after a ±10% move it is off by ~10% toward the old
price, which is the Cedar Planks case. Centred on the median, the trust test rejected about one real price in
five after a move; on the 7-day average, 12–14%, with the same 4.5% in calm markets. The last day's price is
slightly more accurate on average but overshoots after a jump (+6% bias); the 7-day average stays near zero.

## 2026-11-28 — The sell-order cap never goes below the top buy order

**Decision:** a sell order starts from the lower of the live ask and max(28-day median, top buy order), using the
buy order only when it is in line with the item's history (`inLine()`).

**Why:** the median lags a market that has moved up. T5.1 Cedar Planks in Fort Sterling had a buy order at 1,701
against a median of 1,549, and the cap priced a sell order at 1,549, below what you could get by selling instantly
(+65 a unit instead of +207). The buy order is ignored when it's out of line, so one odd high bid can't inflate a
deal; that keeps the original reason for the cap (the Basalt case, whose buy order sat below the median).

## 2026-11-27 — Batches are shrunk to the budget after they're priced

**Decision:** Best deals and Buy here price each batch at its own size, then, if it costs more than your budget
(Pork Pies and Travel Planners included), shrink it in proportion and price it again until it fits
(`withinBudget()`, `src/core/deals.ts`).

**Why:** `affordable()` sizes a batch with the prices before the batch moves them and without hauling costs. Once
prices move against big batches, the real batch can cost more than you have: with a 10M budget, Chestnut Planks
asked for 10.9M on real Americas prices, and a thin market in the tests asked for 1.4M on a 1M budget. A smaller
batch only gets cheaper per unit, so one or two proportional steps fit it; the loop is capped at five.

## 2026-11-27 — A sell order starts no higher than the 28-day median

**Decision:** when you sell with a sell order, `quote()` starts from the lower of the live ask and the 28-day
median daily price (the 7-day average for prices cached without a median), and marks the quote `capped`; the
calculator says so next to the price. Instant sales, at the highest buy order, are left alone.

**Why:** the lowest ask is where the cheapest seller is waiting, not where the item trades. On volatile items the
outlier test's band is wide enough to let an ask well above the trades through: T7 Basalt Block in Fort Sterling
had an ask of 8,449 against a median trade of 7,204 and ranked first by return per day (57.6%). Capped, it makes
371k instead of 622k and drops to second (34.4%); deals whose ask was already below the median don't change. This
was chosen over a per-deal confidence score (MATH.md Part 2 G) as the simpler fix; the score is still open.

## 2026-11-27 — Only markets that trade on most days

**Decision:** Best deals skips a route whose output market traded on fewer than 5 of the last 7 days
(`steady()`, `MIN_DAYS`, `src/core/calc.ts`), and also its raw and lower-tier markets when you buy with buy
orders. Buy here requires the raw material to trade on 5 of 7 days in your city. The calculator shows
"traded only N of the last 7 days" instead of hiding anything.

**Why:** volume alone can't tell "sells every day" from "10,000 once, then nothing", and EVE trading tools
filter by how often an item trades for the same reason. On the Americas snapshot only 294 of 940 item-city
pairs traded all 7 days and 330 traded on fewer than 5; a deal in those depends on a buyer who may not come.
Prices cached by older versions have no day count and are treated as steady rather than dropped.

## 2026-11-27 — Best deals picks the batch size that earns the most, and return per day counts all your silver

**Decision:** for each route, `bestDeals()` tries batch sizes from 100% down to 5% of the most you could sell
and keeps the one with the highest total profit; the chosen sort (profit, hour or day) only orders recipes.
Return per day is profit ÷ max(invested, budget) ÷ max(cycle days, 1).

**Why:** once price impact is modeled, profit as a function of size is a hill: past some size each extra unit
costs more than it earns (with impact `c·q^1.5` against margin `m·q`, the peak is at `q* = (2m/3c)²`). Trying a
handful of sizes finds the top without a solver and costs ~50 ms for the whole map. The size is chosen by total
profit because choosing it by return per day always shrinks the batch toward nothing. For the same reason, return
per day uses all your silver (what a small deal leaves idle earns nothing) and at least one day (capital isn't
redeployed every few minutes); without those two floors a 15-minute deal showed 1,690% a day on real prices.

## 2026-11-27 — Batches sized to your share of the market, with time to sell and return per day

**Decision:** two settings, `share` (your % of an item's daily trading, default 15) and `maxDays` (days you'll
wait to sell, default 3). Best deals and Buy here size a batch to at most `share × daily volume × maxDays`
instead of one full day of volume, and buy orders fill at that same share. Every deal reports
`timing()` (`src/core/deals.ts`): days to fill buy orders, days to sell, the whole cycle, and the return per
day — profit ÷ invested ÷ days — which is also a third way to rank Best deals.

**Why:** capping at one day of volume assumed you could sell the entire market's daily trade yourself; the
other sellers don't disappear. Execution desks in finance plan to take 5–20% of daily volume. And a big margin
that takes ten days to sell earns less, per silver per day, than a small one that sells today; retail measures
the same thing as return on inventory investment (GMROI). Showing the days makes "it will never sell" visible
before you buy.

## 2026-11-27 — Batch size moves the price against you, by the square-root law

**Decision:** `quote()` no longer blends big batches toward the 7-day average. It starts from the price you'd
actually hit and moves it adversely: buying `q` units costs `price × (1 + impact)`, selling earns
`price × (1 − impact)`, with `impact = σ × √(q / daily volume)` (`marketImpact()`, `src/core/calc.ts`), σ the
item's daily volatility from 28 days of history (6% when unknown, the market's median), capped at 50%. A batch
in a market with no trades this week gets the cap.

**Why:** the average mixes trades from both sides of the market; it isn't "the worse price". On the Americas
snapshot the lowest sell order sat above the 7-day average in 65% of item-city pairs and below it in 31%, so the
blend made big purchases cheaper and big sell orders pricier — the opposite of what working through an order
book does. The square-root law is the standard model in finance for the cost of a large order relative to daily
volume: the first units are nearly free, a day's volume costs about one day's volatility, and four times the size
costs twice as much, not four times.

**Alternatives considered:** a linear impact (simpler, but overstates the cost of medium batches); keeping the
blend but only toward the average when it's on the adverse side (still uses a two-sided number as if it were
one side's depth).

## 2026-11-27 — Outliers are judged against each item's own history

**Decision:** `inLine()` (`src/core/calc.ts`) trusts a live price when it is within 3 robust standard
deviations (1.4826 × MAD) of the item's 28-day median price there, never tighter than ±10%. Without the
28-day stats (an older cached snapshot) it keeps the previous ±30%-of-7-day-average rule. With the Safe basis,
an untrusted price is replaced by the median rather than the mean.

**Why:** a fixed ±30% band is too loose for stable items and too tight for volatile ones. On the Americas
snapshot the median item moves about 6% a day, but a tenth of them move 18% or more; the typical MAD is 3% of
the price. The adaptive band accepted 80.7% of live asks versus 79.4% for the old rule, so it is about as
strict overall, but it is strict where prices are normally calm, which is exactly where a lone odd order
stands out. The median is also what Safe should fall back to: one odd day can't move it.

## 2026-11-27 — 28 days of history, summarized with robust statistics

**Decision:** the history request covers 28 days. `mergeHistory()` (`src/core/market.ts`) sums each day
across qualities, then stores, per item and city: units per day and average price over the last 7 full days
(as before), how many of those 7 days had trades, and over 28 days the median daily price, its median
absolute deviation (MAD), and the daily volatility (standard deviation of day-to-day log price changes).

**Why:** a 7-day mean is easy to drag with one odd day, and says nothing about how much a price normally
moves or how regularly the item trades. The median and MAD give an outlier test that adapts to each item;
volatility is what the square-root impact model needs; days traded separates "sells every day" from
"10,000 once, then nothing". Rows for different qualities of the same item used to overwrite each other;
they're summed now. The new fields are optional because prices cached by older versions don't have them.

## 2026-11-27 — Trust is decided on the price as read, before batch sizing

**Decision:** `quote()` records `trusted` from the live price it read (within ±30% of its 7-day average),
before any batch-size adjustment; `trustworthy()` just reads that flag. A history-backed average fallback is
trusted when the item actually trades there.

**Why:** `trustworthy()` used to test the final, size-adjusted price. A batch the size of a day's volume is
priced at the average, and the average always passes a test against itself, so the bigger the batch, the
easier an outlier slipped through the filter. An adjusted price must not vouch for itself.

## 2026-11-27 — No average-price fallback for instant trades

**Decision:** `quote()` only falls back to the 7-day average when you place your own order (buy order or
sell order). An instant buy with no sell orders, or an instant sale with no buy orders, has no price.

**Why:** the fallback exists because buy orders are often missing from the snapshot. That is fine when
*you* post the order: the average is a fair guess at where it fills. But an instant trade needs someone on
the other side; with nobody there it cannot happen at all, at any price. On the Americas snapshot 29% of
item-city pairs had no buy order, so instant-sell deals were being priced against orders that don't exist.

## 2026-11-27 — Best deals' big number follows the active sort

**Decision:** the large, colored number on each Best deals card shows total profit
when sorted by profit, and silver/hour when sorted by hour — with a small label
above it saying which. It previously always showed total profit regardless of the
sort.

**Why:** the ranking was correct (verified against the sort function directly), but
always showing profit large while silver/hour decided the order meant that, sorted
by hour, the big numbers from card to card weren't themselves in order — a different,
unlabeled metric was. That reads as a broken sort even though it isn't one.

## 2026-11-27 — Price trust and batch size are independent, not one toggle

**Decision:** in `quote()` (`src/core/calc.ts`), a big batch always blends its price
toward the 7-day average as it works through the order book — in both the Live and
Safe basis modes, proportionally to how much of a typical day's volume the batch
represents, saturating at one full day. The Live/Safe setting no longer has anything
to do with batch size; it only decides what happens when the single live order is
itself far (more than 30%) from its own 7-day average: Live still prices from it
anyway, Safe substitutes the average instead.

**Why:** the previous version conflated two different concerns under one switch —
"this specific price looks like an outlier" and "I'm trading enough to move the
market" — so turning on "safer for big batches" jumped every price, even for a
10-unit order against a market that trades 10,000 a day, straight to the worst case.
Splitting them means a small order is priced close to what's actually on screen
regardless of the toggle, and a large order realistically approaches the average
regardless of it too; the toggle is left to do the one job its name describes.

**Alternatives considered:** keeping batch-size scaling inside the toggle (so "Safe"
alone would both distrust outliers and scale with size) was simpler to implement but
kept the same conflation that caused the complaint, just with a smoother curve
instead of a hard jump.

## 2026-11-27 — City specializations confirmed in-game, not just from guides

**Decision:** `BONUS_CITY` (`src/core/game.ts`) maps Ore→Thetford, Wood→Fort Sterling,
Fiber→Lymhurst, Hide→Martlock, Rock→Bridgewatch, each at +40%.

**Why:** third-party guides disagreed with each other on two of these pairs
(Fort Sterling/Thetford and Martlock/Bridgewatch swapped). Checked directly against
the city panels in-game, which show the same +40% figure for each resource's
specialized city. Lymhurst/Fiber is the one pair never checked directly in-game
(no conflicting source for it either); treat it as the most likely of the five if it
ever needs re-confirming.

## 2026-11-27 — Price falls back to the 7-day average when there's no live order

**Decision:** `quote()` (`src/core/calc.ts`) returns the 7-day average, flagged
`avgFallback: true`, instead of `missing: true`, whenever the live order for that
side is 0.

**Why:** buy orders specifically are very often simply absent from the market
snapshot (far more often than sell orders), which made the calculator demand a
manual price constantly even though it had already fetched a perfectly usable
average for display. The fallback uses data already being fetched, not a new source.

## 2026-11-27 — Refine city gets a "Best" option, same as buy/sell

**Decision:** the refine-city dropdown in the calculator gained a `Best (bonus city)`
option, resolving to `BONUS_CITY[res]`; it's now the default for a newly picked
resource.

**Why:** buy and sell already had a "best" shortcut; refine didn't, so the dropdown
only ever showed whichever city was last picked and gave no indication that a better
one existed for that resource.

## 2026-11-27 — Gear weight already used defaults to 0

**Decision:** `DEFAULT_SETTINGS.gearKg` (`src/core/settings.ts`) is `0`, not `150`.

**Why:** a fresh install assumed 150kg of worn gear eating into every trip's capacity
before anyone had opened Settings. Empty inventory is the more sensible default;
anyone who actually hauls with gear worn can still set it.

## 2026-11-27 — Overload's 80% speed penalty, actually implemented

**Decision:** `haul()` (`src/core/calc.ts`) applies a 1.25× time multiplier to the
loaded leg when `settings.over` is on, via `loadedStepMin`.

**Why:** the `over` setting's own comment already said "130% load (80% speed)," but
`capacity()` only ever added the 30% capacity — no time cost was ever applied
anywhere. That made overloading look strictly free, which it was never supposed to
be. `haulWith()` was added so the UI can run the same haul both ways and compare.

## 2026-11-27 — Normal-vs-overload comparison is informational only

**Decision:** the silver/hour comparison shown in the calculator's math panel does
not change how Best Deals or Buy Here rank results — those still use the single
current `settings.over` value, same as every other setting.

**Why:** computing every ranked item under both load strategies and picking
whichever wins per item would make the ranking inconsistent — two items could end up
compared under different, silently-chosen assumptions. The comparison is for the
person to read and decide; the setting stays the single source of truth for ranking.

## 2026-11-27 — Travel Planner is a flat per-trip cost, not a distance formula

**Decision:** `settings.tpBack`/`tpCost` (`src/core/settings.ts`) model teleporting
back empty after a loaded leg as a flat silver cost per trip, with no real-time cost.
No distance- or weight-based formula is used.

**Why:** no official formula for Travel Planner cost exists; the only credible
numbers found were from an unaffiliated third-party calculator, unverified against
the game itself. Using the empirically observed average cost for an empty inventory
(mount + bags + boots only) is simpler and no less accurate than reverse-engineering
an unconfirmed formula.

## 2026-11-27 — CLAUDE.md is local-only, never committed

**Decision:** `CLAUDE.md` is listed in `.gitignore` and was removed from the entire
git history (not just going forward).

**Why:** it configures how an AI assistant behaves in this repository; it has no
reason to be part of the project's own public history. Project rules for a
contributor's own tools stay with that contributor, not in the shared repo.

## 2026-11-27 — Best deals shows daily sales volume as its own field

**Decision:** each Best deals card shows `Sells ~{vol}/day in {city}` as a dedicated
line, not folded into the sell step's sentence.

**Why:** the suggested quantity is already capped to one day of trading volume
internally, but that number was easy to miss, buried at the end of a sentence at the
bottom of the card. Seeing it plainly, next to the profit, is what makes a deal
trustworthy at a glance instead of something taken on faith. This does not filter or
exclude anything — a thin-volume deal still shows, now with the number that lets you
judge it yourself.

## 2026-11-27 — Calculator's own summary names the refine and sell cities

**Decision:** the calculator's result card lists `Refine {n} in {city}` and
`Sell {n} {item} in {city}`, alongside the existing buy lines.

**Why:** buy lines always named a city; refine and sell never did anywhere in that
card. Picking "Best" for either dropdown left no visible sign of which city it had
actually resolved to, which looked like the dropdown wasn't doing anything when
changed.

## 2026-11-27 — Untrustworthy prices are flagged in the calculator too

**Decision:** the calculator's price rows show "no sales history to back this up"
when `trustworthy()` (`src/core/calc.ts`) returns false for that price, mirroring
the filter Best deals and Buy here already applied.

**Why:** `trustworthy()` already existed and already screened these prices out of
the two ranked tabs, but the calculator — where a price is picked by hand — showed
any live order at face value, with no way to tell a thin, unconfirmed price apart
from a real one.
