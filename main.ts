// Donchian breakout bot for btc-race-24h-20261201-1800.
//
// The window is a slow grind punctuated by sharp drops, and a full round trip
// costs about 26 bps, while a typical one-minute move is near zero. So the bot
// only trades confirmed breakouts and never chases minute noise: it buys when
// the close prints above the highest high of the previous 120 bars, adds once
// the move confirms itself, and leaves in two stages when the close breaks
// below the lowest low of the previous 60 bars. It sits in cash through
// downtrends instead of catching falling knives.
//
// All decisions use integer prices from the bars the harness sends. Nothing
// here reads the clock, the environment or any randomness: the same hello and
// the same batches always produce the same orders.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';

// Bars of history a signal needs. 120 minutes of highs for an entry keeps the
// bot out of range chop; 60 minutes of lows for an exit lets a real trend run.
const ENTRY_LOOKBACK = 120;
const EXIT_LOOKBACK = 60;

// First buy takes 60% of cash. The rest only follows once the close is 60 bps
// above the average entry, so a false breakout costs a smaller position.
const FIRST_BUY_BPS = 6000;
const ADD_TRIGGER_BPS = 60;

// A breakdown sells half at once. The rest follows on the next bar only if the
// close is still below the low, so a one-bar fake breakdown keeps half the
// position. 200 bps of slippage headroom covers the modelled fill cost
// (about 8 bps at full size) with room for a one-minute gap.
const MAX_SLIPPAGE_BPS = 200;

// Position size tops up to the starting capital only. Profits stay in cash
// instead of compounding into a bigger position.
function startCapital(state: BarsState): bigint {
  return BigInt(state.hello.capital.quote_units);
}

function maxHigh(highs: bigint[], n: number): bigint {
  let m = highs[highs.length - 1] ?? 0n;
  const from = Math.max(0, highs.length - n);
  for (let i = from; i < highs.length; i++) if (highs[i] > m) m = highs[i];
  return m;
}

function minLow(lows: bigint[], n: number): bigint {
  let m = lows[lows.length - 1] ?? 0n;
  const from = Math.max(0, lows.length - n);
  for (let i = from; i < lows.length; i++) if (lows[i] < m) m = lows[i];
  return m;
}

const highs: bigint[] = [];
const lows: bigint[] = [];
let added = false;
let halfOut = false;
// Quote units per base unit, converted to the symbol's price scale, so the
// average entry compares against bar closes directly: cost / qty is off by
// 10^(qty_scale + price_scale - quote_scale) without it.
let entryScale = 10_000_000n;

function onBatch(state: BarsState, batch: Batch): OrderInput[] {
  if (state.warmingUp) return [];
  const bar = batch.bars.find((b) => b.symbol === SYMBOL);
  if (bar === undefined) return [];
  const close = BigInt(bar.c);

  // Signals compare the close against the bars before it, never the bar
  // itself, so decide first and record the bar after.
  const position = state.positions.get(SYMBOL);
  const qty = position?.qty ?? 0n;
  if (qty === 0n) {
    added = false;
    halfOut = false;
  }
  const orders: OrderInput[] = [];

  if (qty > 0n) {
    const avgEntry = (position!.cost * entryScale) / qty;
    if (close < minLow(lows, EXIT_LOOKBACK)) {
      // A one-unit position cannot be halved, so sell it whole instead of
      // sending a zero-quantity order the market would reject.
      if (!halfOut && qty / 2n > 0n) {
        orders.push({ side: 'sell', symbol: SYMBOL, qty: qty / 2n, max_slippage_bps: MAX_SLIPPAGE_BPS });
        halfOut = true;
      } else {
        orders.push({ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
      }
    } else if (!added && close * 10_000n >= avgEntry * (10_000n + BigInt(ADD_TRIGGER_BPS))) {
      const room = startCapital(state) - state.value(SYMBOL, qty);
      const usdc = room < state.cash ? room : state.cash;
      if (usdc > 20_000_000n) {
        orders.push({ side: 'buy', symbol: SYMBOL, notional_quote_units: usdc, max_slippage_bps: MAX_SLIPPAGE_BPS });
        added = true;
      }
    }
  } else if (highs.length >= ENTRY_LOOKBACK && close > maxHigh(highs, ENTRY_LOOKBACK)) {
    const usdc = (state.cash * BigInt(FIRST_BUY_BPS)) / 10_000n;
    if (usdc > 20_000_000n) {
      orders.push({ side: 'buy', symbol: SYMBOL, notional_quote_units: usdc, max_slippage_bps: MAX_SLIPPAGE_BPS });
    }
  }

  highs.push(BigInt(bar.h));
  lows.push(BigInt(bar.l));
  return orders;
}

function onHello(state: BarsState): void {
  const symbol = state.symbols.get(SYMBOL);
  if (symbol !== undefined) {
    entryScale = 10n ** BigInt(symbol.qty_scale + symbol.price_scale - state.hello.capital.quote_scale);
  }
}

await runBars({ onHello, onBatch });
