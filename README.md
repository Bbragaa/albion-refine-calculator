# Albion Refine Calculator

A refining profit calculator for Albion Online, with live market prices: profit, margin, routes and buy orders. It runs entirely in your browser: no account, no server, no install.

**Use it: https://bbragaa.github.io/albion-refine-calculator/** · **[Português abaixo](#português)**

## What it does

- **Calculator**: pick an item, a quantity and the cities where you buy, refine and sell. It shows the profit, what you invest and what to buy. The full breakdown (return rate, station fee, market fees, break-even price, focus, hauling) is one click away.
- **Best deals**: checks every refining recipe with every buy city and sell city on the safe-zone ring, and shows the top routes for your budget, focus and carry weight, step by step.
- **Buy here**: you're standing in a city with an empty ox. It lists the buy orders worth placing there, at what price, the highest price that still keeps your margin, how long they take to fill, and where to refine and sell.
- **Settings**: premium, focus and spec discount, daily bonus, station fee per city, buy order / sell order, carry weight, Pork Pie, harvester backpacks. Saved in your browser.

English and Brazilian Portuguese, including item names.

## How the math works

- Return rate = 1 − 1 ÷ (1 + production bonus). Production bonus: 18 in any city, +40 in the resource's city (Fort Sterling wood, Lymhurst fiber, Martlock hide, Thetford ore, Bridgewatch stone), +59 with focus, plus the daily bonus.
- Station fee = item value × 0.1125 × usage fee ÷ 100.
- Market: 4% sales tax with premium (8% without), plus 2.5% to place a sell order or a buy order.
- The shopping list assumes you refine the returned materials again until less than one recipe set is left.
- Enchanted stone refines into 2, 4 or 8 plain blocks per craft.
- Hauling follows the safe-zone ring (Fort Sterling – Lymhurst – Bridgewatch – Martlock – Thetford). A Pork Pie lasts 30 minutes, so long legs count more than one.

The tests in [`tests/core.test.ts`](tests/core.test.ts) reproduce the worked Steel Bar example from the [Albion Online Grind refining guide](https://albiononlinegrind.com/guides/refining-guide).

## Data

- **Prices and sales volume**: [Albion Online Data Project](https://www.albion-online-data.com/). Players upload them by running the AODP client while they browse the market. **Run the client too**; every player who does makes the prices fresher for everyone.
- **Recipes, item values, focus, weights and names**: generated from [ao-data/ao-bin-dumps](https://github.com/ao-data/ao-bin-dumps) by `npm run data`. A weekly workflow opens a pull request when a game patch changes them.

## Run it locally

Requires Node.js 22.18 or newer.

```sh
npm ci
npm run dev       # http://localhost:5173
npm test          # math tests
npm run check     # type check
npm run data      # rebuild src/data/items.json from the game files
npm run prices    # save a price snapshot into public/data/ (optional)
```

## Deploy

Push to `main` and the **Deploy** workflow publishes the site to GitHub Pages. In the repository settings, set **Pages → Source** to **GitHub Actions** once. The same workflow runs every hour to refresh the bundled price snapshot, so the site opens with recent prices before the browser fetches live ones.

## Project layout

```
src/core/     the math, no browser code: recipes, prices, profit, hauling, rankings
src/data/     items.json, generated from the game files
src/lib/      app state, translations, number formatting
src/ui/       the four tabs and small controls (Svelte)
scripts/      build-data.ts (game files) and build-prices.ts (price snapshot)
tests/        Vitest
```

Contributions are welcome. Keep the math in `src/core` and cover changes there with a test.

Not affiliated with or endorsed by Sandbox Interactive. Albion Online is a trademark of Sandbox Interactive GmbH.

---

## Português

Uma calculadora de lucro de refino para Albion Online, com preços do mercado ao vivo: lucro, margem, rotas e buy orders. Funciona inteira no navegador: sem conta, sem servidor, sem instalar nada.

**Use: https://bbragaa.github.io/albion-refine-calculator/**

### O que faz

- **Calculadora**: você escolhe o item, a quantidade e as cidades de compra, refino e venda. Ela mostra o lucro, quanto você investe e o que comprar. A conta completa (retorno, taxa da estação, taxas de mercado, preço de equilíbrio, foco, transporte) fica a um clique.
- **Melhores negócios**: testa cada receita com cada cidade de compra e de venda do anel de zona segura e mostra as melhores rotas para o seu orçamento, foco e carga, passo a passo.
- **Comprar aqui**: você está numa cidade com o boi vazio. A aba lista as buy orders que valem a pena ali, a que preço, o preço máximo que ainda mantém sua margem, quanto tempo demoram para encher e onde refinar e vender.
- **Configuração**: premium, foco e desconto da spec, bônus diário, taxa da estação por cidade, buy order / sell order, carga, Pork Pie, mochilas de coleta. Fica salva no navegador.

### Dados

Os preços vêm do [Albion Online Data Project](https://www.albion-online-data.com/), enviados por jogadores que usam o cliente deles enquanto olham o mercado. **Rode o cliente também**: cada jogador a mais deixa os preços mais atuais para todo mundo. Receitas, valores, foco, pesos e nomes vêm dos arquivos do jogo ([ao-bin-dumps](https://github.com/ao-data/ao-bin-dumps)).

### Rodar no seu PC

Precisa do Node.js 22.18 ou mais novo: `npm ci`, depois `npm run dev` e abra http://localhost:5173.

Sem afiliação com a Sandbox Interactive.

## License

[MIT](LICENSE)
