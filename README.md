# Naicha Crypto Drift II

Low-volatility paper-trading strategy for the make.fun predicted crypto race
(predicted-crypto-race-01). The bot keeps small long exposure across
BTC/ETH/SOL — roughly 4% of equity per symbol — tilts each target mildly
toward recent drift, builds positions in slices, and flattens before the
deadline. With MPPM(gamma=10) scoring, controlling variance matters more
than chasing upside.

Live bot: `node/bot.mjs` (Node 22+, standard library only, runs on the
entrant's machine; the API key stays in a local 600-permission file and is
never committed). Sandbox entrypoint `main.ts` copies `PREDICTED.json` to
`/output`.

[![make.fun · predicted-crypto-race-01](https://make.fun/badge/predicted-crypto-race-01.svg)](https://make.fun/bounty/predicted-crypto-race-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-01)
[![rank](https://make.fun/badge/predicted-crypto-race-01/dear44558/makefun-predicted-crypto-race3/rank.svg)](https://make.fun/bounty/predicted-crypto-race-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-01)
[![reward](https://make.fun/badge/predicted-crypto-race-01/dear44558/makefun-predicted-crypto-race3/reward.svg)](https://make.fun/bounty/predicted-crypto-race-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-01)
