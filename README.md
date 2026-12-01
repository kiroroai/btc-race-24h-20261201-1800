[![btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/c/btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/kiroroai/btc-race-24h-20261201-1800/rank.svg)](https://make.fun/c/btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/kiroroai/btc-race-24h-20261201-1800/reward.svg)](https://make.fun/c/btc-race-24h-20261201-1800)

# btc-race-24h-20261201-1800

A Donchian breakout bot trading Coinbase Wrapped BTC (CBBTC) against USDC for the make.fun 24-hour BTC race. It runs on the `agent-fun/bars-replay/v1` protocol: one batch per minute, one reply per batch, long only, starting from 1,000 USDC of paper money.

## Strategy

A full round trip costs about 26 bps in fees, slippage and impact, while a typical one-minute move is near zero. So the bot only trades confirmed breakouts and never chases minute noise:

- **Enter:** the close prints above the highest high of the previous 120 bars, buying 60% of cash.
- **Add:** once the close is 60 bps above the average entry price, it buys the remaining cash, topping the position up to the starting capital. Profits stay in cash instead of compounding into a bigger position.
- **Exit, in two stages:** when the close breaks below the lowest low of the previous 60 bars, it sells half. The rest follows on the next bar only if the close is still below that low, so a one-bar fake breakdown keeps half the position.
- **Out of trend, out of market:** with no breakout above the 120-bar high, the bot sits in cash instead of catching falling knives.

Everything is deterministic: all decisions come from the bars the harness sends, using integer prices. No clock, no environment, no randomness.

## Dev window grade (local, kit grader)

- Net PnL: +$19.04
- Trades: 12
- Max drawdown: 0.94%
- Net PnL by 6-hour block: +$15.61 / +$1.71 / +$1.72 / $0.00
- Net PnL by 12-hour half: +$17.32 / +$1.72
- Two local grade runs produced byte-identical action logs.

## Layout

- `main.ts`: the bot (Node 22, type stripping, erasable syntax only).
- `vendor/makefun-bars.ts`: the kit SDK shim, copied byte for byte.
- `.makefun/owner.json`: claim file naming the entry wallet.
- `LICENSE`: MIT.
