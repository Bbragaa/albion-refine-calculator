# Does the data support the pricing model? A backtest

The pricing model grew piece by piece: a 28-day median/MAD trust test, square-root market impact `σ√(q/V)`,
batches sized to a share of daily volume, sell orders capped at the 28-day median. Two real cases then went
wrong. Cedar Planks T5.1 in Fort Sterling had a buy order at 1,701 while the median cap held the sell order at
1,549. One odd day pushed σ for Pine Planks T4.1 in Lymhurst to 42.7%, which made a 6,330-unit buy 25%
dearer. This study tests each piece against six months of market history, so the data decides what stays.

**Data.** Daily history from the Albion Online Data Project (Americas). It covers every raw, refined and
lower-tier item in `RECIPES`, every tier and enchantment, in the five ring cities, from 2026-05-31 to
2026-11-27. That is 181 days, the most the API keeps. Qualities are summed per day, as `mergeHistory()` does.
That gives 1,225 item × city series. The script checks that its own windows reproduce the app's
`mergeHistory()` numbers exactly (median, MAD, σ, 7-day average, units per day) before it reports anything.

**Method.** At every day *t* with enough history (≥ 10 traded days in the last 28, ≥ 1 in the last 7),
the script uses only data up to *t* and predicts what happens over days *t+1..t+3*, the 3 days you wait. That
gives 182,248 observations. "Steady" means traded on ≥ 5 of the last 7 days, the filter Best deals applies;
nearly all observations (174,311) are steady.

**Rerun:** `node scripts/backtest.ts [cache.json]`. The script downloads into the cache file once (7
requests, gzip), then reads from it. A later run will show newer data and slightly different numbers.

---

## Verdict

| Piece | What the data says | Recommendation |
|---|---|---|
| 28-day median as the sell anchor / cap | Worst of the anchors tested: 4.1% median error against 3.1% for the last day. After the market moves ±10%, it is off by ~10% in the direction of the old price | **Change**: cap sell orders at the 7-day average (`avg`, already fetched), and never below the live top buy order |
| Median clamped to the 7-day range | Better than the plain median (3.7%), still lags after a move (−7.7% bias after a rise) | **Don't adopt**; the 7-day average beats it |
| Trust test: median ± max(3 × 1.4826 × MAD, 10%) | The width is fine (4.5% false alarms in calm markets). Centred on the 28-day median, it rejects 22% of real prices after a move | **Change** the centre to the 7-day average (22% → 12–14%); **keep** the width |
| Square-root impact `σ√(q/V)` | Daily data shows no sign of it (ρ = 0.02 between a day's volume and its price move). At the batch cap it is a 4.1% median (10.7% 90th pct) haircut per side, larger than the anchor's own error | **Drop** it; the volume-share cap already sizes the batch |
| σ = stdev of daily log changes | Ranks risk as well as the robust version (ρ 0.46 vs 0.45), but one odd day inflates it 3× or more in 11% of observations | **Drop** with the impact. If σ is ever needed (e.g. a confidence score), use 1.4826 × MAD |
| Batch = 15% × 7-day volume × 3 days | Unbiased: the median batch needs 15.5% of the real next-3-day volume. It needs > 2× the share 8.5% of the time, and more than the whole market 1.7% of the time | **Keep** at 15% |
| Trades on ≥ 5 of 7 days | Thin markets are where sizing fails: under 100/day, a quarter of batches need > 2× the share | **Keep** |
| Return per day, budget fit | Arithmetic on the prices and volumes above; daily history can't test them | **Keep** |

**Is the model too complicated?** Partly. The data supports the simple parts: fresh prices, a volume cap
and a "steady market" filter. It does not support the 28-day median as an anchor or the square-root impact.
With the changes above, the model is close to the older live-price version, plus the volume cap and the
trust test, and the two pieces that caused the Cedar and Pine Planks errors are gone.

---

## 1. Sell-price anchors

Each anchor predicts the volume-weighted average price over the next 3 days. Error = prediction ÷ actual − 1.
Cells show median |error| / median error (bias; + means the prediction was too high).

| Group | N | Last day | 7-day mean | 7-day median | 28-day median | Median clamped to 7-day range |
|---|---|---|---|---|---|---|
| All eligible | 179,158 | 3.1% / −0.2% | 3.3% / +0.3% | 3.2% / −0.2% | 4.1% / +0.2% | 3.6% / +0.1% |
| Steady | 174,311 | 3.1% / −0.2% | 3.3% / +0.3% | 3.2% / −0.2% | 4.1% / +0.2% | 3.7% / +0.1% |
| volume < 10/day | 4,699 | 3.8% / 0.0% | 4.0% / 0.0% | 3.5% / 0.0% | 3.7% / +0.4% | 3.3% / 0.0% |
| 10–100 | 25,537 | 3.6% / 0.0% | 3.4% / +0.3% | 3.2% / −0.1% | 3.7% / +0.2% | 3.5% / +0.1% |
| 100–1k | 37,071 | 2.8% / −0.3% | 2.7% / +0.5% | 2.6% / −0.2% | 3.2% / +0.2% | 2.9% / +0.1% |
| 1k–10k | 46,688 | 2.3% / −0.2% | 2.5% / +0.3% | 2.5% / −0.1% | 3.4% / +0.5% | 3.0% / +0.3% |
| ≥ 10k | 65,163 | 3.9% / −0.3% | 4.4% / +0.3% | 4.3% / −0.3% | 5.7% / −0.1% | 5.0% / −0.2% |

The ≥ 10k/day items are the cheap ones (median price ~340 silver, a quarter under 106). There, one silver of
rounding is already a few percent, which is why their errors are higher.

Where the median fails is after the market moves (steady markets, split by the last day against the median):

| Last day vs median | N | Last day | 7-day mean | 7-day median | 28-day median | Clamped |
|---|---|---|---|---|---|---|
| below −10% | 18,900 | 7.9% / −6.7% | 6.3% / +2.4% | 6.6% / +1.4% | 11.7% / **+10.9%** | 9.3% / +8.1% |
| within ±10% | 139,181 | 2.5% / −0.1% | 2.8% / +0.3% | 2.7% / −0.1% | 3.3% / +0.1% | 3.0% / +0.1% |
| above +10% | 16,230 | 7.7% / +5.8% | 6.2% / −1.0% | 6.5% / −3.1% | 10.4% / **−9.7%** | 8.7% / −7.7% |

Prices don't return to the 28-day median within 3 days. After a jump they partly fall back (the last day is
6% too high), and the 7-day average lands in between with almost no bias. Capping a sell order at the
median after a rise under-prices it by about 10%. That is the Cedar Planks case.

Per series (1,202 steady series with ≥ 30 observations), the anchor with the lowest error is the last day
for 46% of them, the 7-day mean for 20%, the 7-day median for 21%, the clamp for 7% and the 28-day median for 6%.

**Why the 7-day average and not the last day**, although the last day wins on average: it is nearly as
accurate (3.3% vs 3.1%) and it holds up much better after a move (6.2% vs 7.7%, bias −1% vs +6%). The app
already has it (`VolumePoint.avg`). The 7-day median is equally good but would need a new field. The cap
also needs a floor that the history can't see: a sell order below the live top buy order is never right,
because selling to that buy order pays more. That floor alone fixes the Cedar case, where the 7-day average
today (1,534) is below the median (1,549) too.

## 2. Trust test

`inLine()` is applied to the next traded day's real average price, a price that really happened. Any flag
here is a false alarm. The band width stays the app's; only the centre changes.

| Last day vs median | N | Centred on the 28-day median (app) | on the 7-day mean | on the 7-day median |
|---|---|---|---|---|
| all | 174,311 | 8.1% | 6.0% | 5.9% |
| below −10% | 18,900 | 22.7% | 12.0% | 12.5% |
| within ±10% | 139,181 | 4.5% | 4.3% | 4.1% |
| above +10% | 16,230 | 21.7% | 13.5% | 13.8% |

In calm markets the band is about right, flagging 4.5% of real prices. After a move, the median-centred band
throws out one real price in five. The history can't measure the other side: how many bogus live orders each
version catches. A manipulated price that holds for several days pulls the 7-day average with it sooner than
the median, so the median is the stricter guard, at the cost of these false alarms.

## 3. Sizing

Predicted market = 3 × the 7-day mean daily volume (the app's `perDay`). The ratio is the volume actually
traded over the next 3 days ÷ that prediction. "Needs more than the share" means ratio < 1, the same for
every share, since the share cancels out.

| Group | N | median ratio | 25th pct | ratio < 1 | ratio < 0.5 | nothing traded |
|---|---|---|---|---|---|---|
| All eligible | 182,248 | 0.97 | 0.76 | 55.0% | 9.7% | 1.7% |
| Steady | 175,847 | 0.97 | 0.77 | 54.9% | 8.5% | 0.9% |
| volume < 10/day | 5,567 | 1.17 | 0.30 | 46.1% | 31.9% | 15.6% |
| 10–100 | 26,420 | 0.93 | 0.48 | 53.7% | 25.9% | 3.3% |
| 100–1k | 37,618 | 0.93 | 0.66 | 56.3% | 13.2% | 1.5% |
| 1k–10k | 47,221 | 0.97 | 0.78 | 55.0% | 5.8% | 1.1% |
| ≥ 10k | 65,422 | 0.97 | 0.85 | 55.4% | 2.1% | 0.4% |

The share of the next 3 days' real volume the batch actually needs (steady markets):

| Share assumed | median needed | 90th pct | needs > 2× the share | needs > 50% of the market | needs > 100% |
|---|---|---|---|---|---|
| 10% | 10.3% | 18.6% | 8.5% | 2.2% | 1.4% |
| 15% | 15.5% | 27.8% | 8.5% | 3.5% | 1.7% |
| 20% | 20.7% | 37.1% | 8.5% | 5.5% | 2.2% |

The 7-day mean volume runs slightly high: a burst day lifts it, so 55% of the time the next days trade less.
The other estimates were no better. The 28-day median volume misses by a typical ×1.21, the 7-day median by
×1.24 and the 7-day mean by ×1.23. That is too small a gain to switch. 15% keeps the batch under half the
real market 96.5% of the time.

## 4. Volatility

The app's σ is the stdev of daily log price changes over 28 days. The robust alternative is 1.4826 × the MAD
of the same changes.

| Group | N | median σ sd | median σ MAD | differ > 3× | sd > 3× MAD | MAD > 3× sd | sd = 0 | MAD = 0 |
|---|---|---|---|---|---|---|---|---|
| All eligible | 182,248 | 6.2% | 3.8% | 12.3% | 12.3% | 0.0% | 0.0% | 0.1% |
| Steady | 175,847 | 6.0% | 3.8% | 11.3% | 11.3% | 0.0% | 0.0% | 0.1% |

Against the next 3 days (steady, N = 174,311; realized σ = RMS of the daily log changes from *t* to *t+3*):

| | σ sd | σ MAD |
|---|---|---|
| Spearman ρ with realized σ | 0.463 | 0.449 |
| Spearman ρ with the clamped anchor's 3-day error | 0.302 | 0.294 |
| next day's move beyond 1σ (31.7% if σ were right and moves normal) | 24.9% | 37.6% |
| next day's move beyond 2σ (4.6% if normal) | 7.9% | 17.1% |
| where sd > 3× MAD (N = 19,496): median σ | 11.2% | 2.2% |
| … realized there (median) | 4.2% | |

Both rank risk about equally well. The sd is too wide for an ordinary day (only 25% of moves pass 1σ, against
32% for a normal distribution), and the MAD version is too narrow for the tails (17% pass 2σ, against 4.6%).
Daily moves are fat-tailed. Where the two disagree by 3× or more, the next days look ordinary (4.2%). The
odd day behind the high sd was a one-off, not a trait of the item. Pine Planks T4.1 in Lymhurst is that
case: two odd days (1,248 on 11-02 and 131 on 11-17, against a normal ~340) give σ sd = 42.7%, while σ MAD =
12.6% and the price MAD is 5.6%.

## 5. Does the square-root impact add anything?

Once a batch is capped at `share × V × days`, `q/V` is at most 0.15 × 3 = 0.45. The impact then reduces to
`σ × √0.45 = 0.67 σ`, the same for every item at the cap. All it adds is a volatility tax, applied on the buy
side and on the sell side:

| σ used | median impact at the cap | 90th pct | ≥ 5% |
|---|---|---|---|
| sd (the app; 0 → 6% default) | 4.1% | 10.7% | 38% of observations |
| MAD | 2.6% | 6.8% | 18% |

That is as large as the whole forecast error of the anchors (3.1–3.7%), and it is charged twice per deal.

Is there impact to model at all? If trading volume moved prices by the square-root law, days with
unusually high volume would show larger price moves. They barely do:

| Day's volume ÷ 7-day mean | N | median \|move\| / σ MAD | square-root law, pinned to the 1–2 row |
|---|---|---|---|
| 0–0.5 | 25,114 | 0.79 | 0.35 |
| 0.5–1 | 76,151 | 0.64 | 0.55 |
| 1–2 | 60,499 | 0.69 | 0.69 |
| 2–4 | 10,730 | 0.87 | 0.98 |
| 4+ | 2,998 | 0.94 | 1.47 |

Spearman ρ between volume and the size of the move is 0.02 (N = 175,492). The quietest days move the most,
because a few trades make a noisy average. A day with 4× the usual volume moves the price 0.94σ, where the
law predicts 1.47σ.

**So no:** at the sizes the cap allows, the impact term is mostly a second, noisier penalty on volatile
items, fed by the σ that one odd day can blow up. The cap does the real work. Without impact, profit grows
almost linearly with size, so the size search will mostly settle on the largest batch that fits. It can
stay for the Pork Pie and trip costs, which step with weight.

---

## Limits

- **No order book.** History has only the daily average price and units traded. The "last day" anchor is
  not the live ask or bid, which are fresher and sit a spread away from the trades. The spread, and how far
  an instant trade walks the book, can't be tested here. Buying with buy orders (waiting for fills) is what
  the volume cap models best.
- **Overlapping windows.** Consecutive days share 2 of their 3 future days, so the 182,248 observations
  overstate the independent evidence. The per-series counts (1,202 series) are the fairer tally. The
  differences that drive the verdict (median vs 7-day average after a move, 22% vs 12% false alarms) are large.
- **Unsigned volume.** A day with heavy buying and heavy selling cancels out in the impact test. This is
  an absence of evidence at daily resolution, not a proof that big trades are free.
- **Crowd-sourced data.** A day without rows can be a day nobody uploaded. Volume counts only the trades
  players' clients saw.
- **One server, one half-year:** Americas, 2026-05-31 to 2026-11-27.
