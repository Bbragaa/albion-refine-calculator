# Albion Refine Calculator

A wood refining profit calculator for Albion Online. You type the prices; it tells you the profit, with
market fees, premium, focus and your refining specialization counted. It runs entirely in your browser: no
account, no server, no install.

**Use it: https://bbragaa.github.io/albion-refine-calculator/** · **[Português abaixo](#português)**

## What it does

- Pick a plank (T2, T3, T4–T8 at .0–.4) and how many to make.
- Type three prices: the logs, the plank one tier down, and the plank you sell.
- See the profit, what you invest, your return, and the shopping list. "Show the math" has the return rate,
  station fee, market fees, break-even price, focus per plank and silver per focus point.
- Your setup is saved in your browser: premium, focus available, wood refining specialization (T4–T8),
  today's daily bonus, refining in Fort Sterling or not, the station fee, and buy order / sell order.

English and Brazilian Portuguese, including log and plank names.

## How the math works

- Return rate = 1 − 1 ÷ (1 + production bonus). Production bonus: 18 anywhere, +40 in Fort Sterling (wood's
  city), +59 with focus, plus the daily bonus.
- Station fee = item value × 0.1125 × usage fee ÷ 100.
- Market: 4% sales tax with premium (8% without), plus 2.5% to place a sell order or a buy order.
- Focus per plank = base focus × 0.5^(efficiency ÷ 10,000). Efficiency = 250 × your level in the plank's
  tier + 30 × the sum of your T4–T8 levels.
- The shopping list assumes you refine the returned materials again until less than one recipe set is left.

Every formula, with worked examples: [docs/MATH.md](docs/MATH.md). The tests in
[`tests/core.test.ts`](tests/core.test.ts) reproduce the worked example from the
[Albion Online Grind refining guide](https://albiononlinegrind.com/guides/refining-guide).

## Run it locally

Requires Node.js 22.18 or newer.

```sh
npm ci
npm run dev       # http://localhost:5173
npm test          # math tests
npm run check     # type check
```

## Deploy

Push to `main` and the **Deploy** workflow publishes the site to GitHub Pages. In the repository settings,
set **Pages → Source** to **GitHub Actions** once.

## Project layout

```
src/core/     the math, no browser code: wood recipes (wood.ts), profit (calc.ts), your settings
src/lib/      app state, translations, number formatting
src/ui/       the page and small controls (Svelte)
tests/        Vitest
```

Contributions are welcome. Keep the math in `src/core` and cover changes there with a test.

Not affiliated with or endorsed by Sandbox Interactive. Albion Online is a trademark of Sandbox Interactive GmbH.

---

## Português

Uma calculadora de lucro de refino de madeira para Albion Online. Você digita os preços e ela mostra o lucro,
contando taxas de mercado, premium, foco e a sua especialização de refino. Funciona inteira no navegador: sem
conta, sem servidor, sem instalar nada.

**Use: https://bbragaa.github.io/albion-refine-calculator/**

### O que faz

- Você escolhe a tábua (T2, T3, T4–T8 de .0 a .4) e a quantidade.
- Digita três preços: os troncos, a tábua do tier anterior e a tábua que vai vender.
- Vê o lucro, quanto investe, o retorno e a lista de compras. Em "Ver a conta" ficam a taxa de retorno, a
  taxa da estação, as taxas de mercado, o preço de equilíbrio, o foco por tábua e a prata por ponto de foco.
- A sua configuração fica salva no navegador: premium, foco disponível, especialização de refino de madeira
  (T4–T8), bônus diário, refinar em Fort Sterling ou não, a taxa da estação e buy order / sell order.

### Rodar no seu PC

Precisa do Node.js 22.18 ou mais novo: `npm ci`, depois `npm run dev` e abra http://localhost:5173.

Sem afiliação com a Sandbox Interactive.

## License

[MIT](LICENSE)
