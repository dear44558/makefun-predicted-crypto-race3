// Naicha Crypto Drift II — live paper-trading bot for predicted.gg.
//
// Scoring is MPPM(gamma=10), which punishes variance hard, so the design
// goal is a smooth equity curve rather than maximum return:
//   * target exposure ~4% of equity in each of BTC/ETH/SOL,
//   * each target tilted by drift since the window opened (lean into
//     strength a little, capped both ways so a spike never loads us up),
//   * positions built and trimmed in slices of at most $400 — the venue
//     rejects orders larger than 10% of a symbol's last-minute volume,
//   * a guaranteed-activity fallback so the >=10 fills gate is met even
//     if prices sit still all window,
//   * everything flattened shortly before the deadline.
// Every race order carries client_order_id mf1.<commit8>.<n> so the tape
// can be attributed to this repo commit. The API key is read from a local
// 600-permission file on the entrant's machine and never committed.
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';

const TAG = process.env.BOT_TAG; // crypto3
const ASSET = process.env.ASSET_CLASS; // crypto
const SYMBOLS = process.env.SYMBOLS.split(',');
const COMMIT8 = process.env.RACE_COMMIT8;
const END = Date.parse(process.env.END_UTC);
const TICK = Number(process.env.TICK_SEC || 300) * 1000;
const FRAC = Number(process.env.TARGET_FRAC || 0.04); // per symbol
const KEYFILE = `/home/hatch/.makefun/predicted-${TAG}.json`;
const STATEFILE = `/home/hatch/.makefun/predicted-${TAG}-state.json`;
const LOGFILE = `/home/hatch/.makefun/predicted-${TAG}-bot.log`;
const apiKey = JSON.parse(readFileSync(KEYFILE, 'utf8')).api_key;

let state = { n: 0, startPrices: {}, orders: 0 };
try { state = { ...state, ...JSON.parse(readFileSync(STATEFILE, 'utf8')) }; } catch {}
const save = () => writeFileSync(STATEFILE, JSON.stringify(state), { mode: 0o600 });
const log = (m) => {
  const line = `${new Date().toISOString()} ${m}\n`;
  appendFileSync(LOGFILE, line);
  console.log(line.trim());
};

async function api(path, init = {}) {
  const r = await fetch(`https://api.predicted.gg${path}`, {
    ...init,
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', ...(init.headers || {}) },
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${path}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

// predicted.gg serves no quotes, so read spot from Coinbase Exchange.
async function price(sym) {
  const r = await fetch(`https://api.exchange.coinbase.com/products/${sym}/ticker`);
  const j = await r.json();
  return Number(j.price);
}

async function order(sym, side, qty) {
  state.n += 1;
  save();
  const body = {
    client_order_id: `mf1.${COMMIT8}.${state.n}`,
    symbol: sym,
    asset_class: ASSET,
    side,
    qty: qty.toFixed(6),
    type: 'market',
    time_in_force: process.env.TIF || 'gtc',
  };
  const res = await api('/v1/orders', { method: 'POST', body: JSON.stringify(body) });
  state.orders += 1;
  save();
  log(`order ${body.client_order_id} ${side} ${body.qty} ${sym} -> ${res.order?.status ?? 'accepted'}`);
  return res;
}

function positionsMap(raw) {
  const arr = Array.isArray(raw) ? raw : (raw.positions || []);
  const m = {};
  for (const p of arr) m[p.symbol] = Number(p.qty ?? p.quantity ?? 0);
  return m;
}

async function tick() {
  const now = Date.now();
  const acct = await api('/v1/account');
  const equity = Number(acct.equity ?? acct.account?.equity ?? 100000);
  const pos = positionsMap(await api('/v1/positions'));
  const prices = {};
  for (const s of SYMBOLS) prices[s] = await price(s);
  for (const s of SYMBOLS) if (!state.startPrices[s]) state.startPrices[s] = prices[s];
  save();
  log(`tick equity=${equity.toFixed(2)} prices=${JSON.stringify(prices)} pos=${JSON.stringify(pos)} orders=${state.orders}`);

  // Flatten shortly before the deadline: lock in whatever drift we caught
  // and stop adding variance to the final split.
  if (now > END - 10 * 60 * 1000) {
    for (let round = 0; round < 6; round++) {
      const cur = positionsMap(await api('/v1/positions'));
      let anyLeft = false;
      for (const s of SYMBOLS) {
        let left = cur[s] || 0;
        while (left > 1e-9) {
          anyLeft = true;
          const q = Math.min(left, 400 / prices[s]);
          try { await order(s, 'sell', q); } catch (e) { log(`flatten error ${s}: ${e.message}`); break; }
          left -= q;
        }
      }
      if (!anyLeft) break;
      await new Promise((r) => setTimeout(r, 20000));
    }
    log('flattened; exiting');
    process.exit(0);
  }

  for (const s of SYMBOLS) {
    const drift = prices[s] / state.startPrices[s] - 1;
    const tilt = Math.max(0.6, Math.min(1.4, 1 + drift * 8));
    const target = equity * FRAC * tilt;
    const current = (pos[s] || 0) * prices[s];
    const diff = target - current;
    // Deadband: only trade when meaningfully off target, to avoid churn.
    if (Math.abs(diff) > Math.max(120, target * 0.15)) {
      const slice = Math.sign(diff) * Math.min(Math.abs(diff), 400);
      try { await order(s, slice > 0 ? 'buy' : 'sell', Math.abs(slice) / prices[s]); }
      catch (e) { log(`order error ${s}: ${e.message}`); }
    }
  }

  // Activity floor: if the market has been too quiet to reach the fills
  // gate, do small round trips late in the window.
  const remaining = END - now;
  if (state.orders < 12 && remaining < 6 * 3600 * 1000) {
    const s = SYMBOLS[0];
    const held = (pos[s] || 0) * prices[s];
    try { await order(s, held > 600 ? 'sell' : 'buy', 200 / prices[s]); }
    catch (e) { log(`churn error: ${e.message}`); }
  }
}

log(`bot start tag=${TAG} symbols=${SYMBOLS} commit8=${COMMIT8} end=${new Date(END).toISOString()}`);
while (Date.now() < END) {
  try { await tick(); } catch (e) { log(`tick error: ${e.message}`); }
  await new Promise((r) => setTimeout(r, TICK));
}
log('window ended');
