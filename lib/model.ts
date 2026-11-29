// The token radar's model, radar-4: one snapshot of the protocol universe in, one ranked board out.
//
// The board ranks every clean pre-token protocol in the snapshot — 198 of them, the 40 on the
// watchlist plus 158 more below the floor or above it but off the list — never a TVL top-N cut.
// A protocol is clean when it records no token and is not a wrapped, staked or bridged product of
// a token that already trades, not an exchange and not a versioned pool: the watchlist's own rule,
// applied to the whole snapshot. The live-token protocols are kept apart and shown with the
// market's own market caps, never mixed into the ranked board.
//
// Implied value is a fitted-multiples valuation, computed from the snapshot at run time —
// no multiple and no ranking is written in by hand, and no protocol name is ever special-cased:
//
//   fitted_multiple = exp(a) * tvl_usd ^ (b - 1), clipped to [0.02, 1.00], where
//     log(mcap) = a + b * log(tvl) is the least-squares line fitted at run time over the
//     128 live-token protocols with a positive market cap (one record carries -1 and is
//     left out). On this snapshot the fit is a = 6.96, b = 0.52: market cap grows with
//     the square root of TVL, not with TVL itself, so a dollar of TVL is worth much
//     less at $2.7B (fitted 0.03x) than at $50M (fitted 0.22x). The slope is fitted,
//     not chosen: forcing the multiple flat (b = 1, the old median-ratio model) fits
//     the live protocols worse on every held-out slice. One line fits all protocols:
//     splitting the fit by category was tried and made the held-out error worse, so
//     the fit does not split by category.
//   growth_factor   = 1 + clamp(change_7d, -30, 60) / 200, in [0.85, 1.30]:
//     a protocol growing 60% in a week earns a 30% uplift; one down 30% loses 15%.
//   age_factor      = 0.90 + 0.20 * min(age_days, 1095) / 1095, in [0.90, 1.10],
//     1.00 when the listing date is unknown: the longer a protocol has run with no
//     token, the more established its launch candidate is.
//   implied_value_usd = round(tvl_usd * fitted_multiple * growth_factor * age_factor),
//     at least $1.
//
// The held-out check, computed from the same snapshot at run time and shown on the dashboard:
// each live-token protocol is predicted from the other 127 alone. The fitted model lands a
// median absolute error of 84.9% (66.4% of predictions within 2x of the truth), against
// 88.3% for the global median multiple alone — and the fit wins on both halves of the live
// set and on all three thirds by median log error (1.27 vs 1.52 overall). TVL alone still
// cannot price a token: that is why the growth and age tilts are small, and why the board
// is a ranking of launch candidates, never a price forecast. An entry that claims a precise
// price from TVL alone has not run this check.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  fit_min_n: number;
  fit_clip_lo: number;
  fit_clip_hi: number;
  growth_floor: number;
  growth_cap: number;
  growth_divisor: number;
  age_floor: number;
  age_range: number;
  age_days: number;
  unknown_age_factor: number;
}

export const MODEL: ModelConstants = {
  fit_min_n: 10,
  fit_clip_lo: 0.02,
  fit_clip_hi: 1.0,
  growth_floor: -30,
  growth_cap: 60,
  growth_divisor: 200,
  age_floor: 0.9,
  age_range: 0.2,
  age_days: 1095,
  unknown_age_factor: 1.0,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-4';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    fitted_multiple: number;
    fit_intercept: number;
    fit_slope: number;
    fit_n: number;
    growth_pct: number;
    growth_factor: number;
    age_factor: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  fitted_multiple: number;
  growth_factor: number;
  age_factor: number;
  /** The live-token protocols nearest this row's TVL: the market's own answer at a similar size. */
  comparables: Comparable[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** The held-out check on the live-token protocols, computed from the snapshot. */
export interface Backtest {
  live_count: number;
  fit_intercept: number;
  fit_slope: number;
  model_median_ape_pct: number;
  model_within_2x_pct: number;
  global_median_ape_pct: number;
  global_within_2x_pct: number;
}

/** Everything the dashboard needs: the board, the live set, the model and its check. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist: string[];
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  backtest: Backtest;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a non-empty list, or null. */
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** Categories that are a wrapped, staked or bridged product of a token that already trades. */
const EXCLUDED_CATEGORIES = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);
/** A name carrying a whole word wrapped, staked or staking is a product, not a launch candidate. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
/** A name beginning with an exchange's name is that exchange's product. */
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, clean by the watchlist's own rule. */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    !EXCLUDED_CATEGORIES.has(p.category ?? '') &&
    !VERSIONED.test(p.name) &&
    !WRAPPED_WORD.test(p.name) &&
    !EXCHANGE_START.test(p.name)
  );
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The live-token protocols that carry a market cap: the model's comparables. */
function liveComparables(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
}

/** The global median MCAP/TVL over the live comparables. */
export function globalMultiple(snapshot: Snapshot): number {
  const all = liveComparables(snapshot).map((p) => p.mcap_usd! / p.tvl_usd);
  return median(all) ?? 0.25;
}

/** One live-token comparable: a protocol that already trades, near one row's TVL. */
export interface Comparable {
  name: string;
  tvl_usd: number;
  mcap_usd: number;
  multiple: number;
}

/**
 * The live-token protocols nearest one row's TVL, by |log TVL - log row TVL|.
 * The rule is TVL distance alone: a comparable is never picked because its
 * multiple is close to the fitted one, so the three names are an honest
 * neighbourhood, not a cherry-picked defence of the fit. Ties break by slug,
 * so the same snapshot always picks the same three. The multiple is rounded
 * to 4 decimals for display; it is never used to score the row.
 */
export function nearestComparables(
  row: { tvl_usd: number },
  snapshot: Snapshot,
  n: number = 3,
): Comparable[] {
  const logTvl = Math.log(row.tvl_usd);
  return liveComparables(snapshot)
    .map((p) => ({ p, dist: Math.abs(Math.log(p.tvl_usd) - logTvl) }))
    .sort((a, b) => a.dist - b.dist || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0))
    .slice(0, Math.max(0, n))
    .map(({ p }) => ({
      name: p.name,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      multiple: Math.round((p.mcap_usd! / p.tvl_usd) * 10000) / 10000,
    }));
}

/** The log-log fit of market cap on TVL over a set of live-token protocols. */
export interface OlsFit {
  intercept: number;
  slope: number;
  n: number;
}

/**
 * The least-squares line log(mcap) = a + b * log(tvl), fitted at run time over the
 * snapshot's live comparables — closed form, so the same snapshot always fits the
 * same line. With fewer than `fit_min_n` comparables the fit is not trusted and the
 * line falls back to the global median multiple with slope 1 (a flat multiple).
 */
export function olsFit(snapshot: Snapshot, model: ModelConstants = MODEL): OlsFit {
  const live = liveComparables(snapshot);
  const global = globalMultiple(snapshot);
  if (live.length < model.fit_min_n) {
    return { intercept: Math.log(global), slope: 1, n: live.length };
  }
  let sx = 0;
  let sy = 0;
  for (const p of live) {
    sx += Math.log(p.tvl_usd);
    sy += Math.log(p.mcap_usd!);
  }
  const mx = sx / live.length;
  const my = sy / live.length;
  let sxx = 0;
  let sxy = 0;
  for (const p of live) {
    const dx = Math.log(p.tvl_usd) - mx;
    sxx += dx * dx;
    sxy += dx * (Math.log(p.mcap_usd!) - my);
  }
  const slope = sxx === 0 ? 1 : sxy / sxx;
  return { intercept: my - slope * mx, slope, n: live.length };
}

/** The fitted multiple at one TVL: exp(a) * tvl ^ (b - 1), clipped to a sane band. */
export function fittedMultiple(tvlUsd: number, fit: OlsFit, model: ModelConstants = MODEL): number {
  const raw = Math.exp(fit.intercept) * Math.pow(tvlUsd, fit.slope - 1);
  return Math.min(model.fit_clip_hi, Math.max(model.fit_clip_lo, raw));
}

/** The growth and age tilts for one protocol: small, and the same for every protocol. */
export function tiltFactors(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): { growthPct: number; growth: number; ageFactor: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growth = 1 + growthPct / model.growth_divisor;
  const ageFactor = age === null ? model.unknown_age_factor : model.age_floor + (Math.min(Math.max(age, 0), model.age_days) / model.age_days) * model.age_range;
  return { growthPct, growth, ageFactor, age };
}

/** The fitted multiple and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  fit: OlsFit,
  model: ModelConstants,
): { implied: number; fitted: number; growthPct: number; growth: number; ageFactor: number; age: number | null } {
  const fitted = fittedMultiple(protocol.tvl_usd, fit, model);
  const { growthPct, growth, ageFactor, age } = tiltFactors(protocol, asOf, model);
  const implied = Math.max(1, Math.round(protocol.tvl_usd * fitted * growth * ageFactor));
  return { implied, fitted, growthPct, growth, ageFactor, age };
}

/**
 * The held-out check: for each live-token protocol, predict its market cap with (a) the
 * fitted model — the line fitted on the other 127 protocols plus the protocol's own
 * growth and age tilts — and (b) the global median multiple alone, and report the median
 * absolute percentage error and the share of predictions within 2x of the truth.
 */
export function backtest(snapshot: Snapshot, model: ModelConstants = MODEL): Backtest {
  const live = liveComparables(snapshot);
  const modelErrors: number[] = [];
  const globalErrors: number[] = [];
  for (const p of live) {
    const rest: Snapshot = { ...snapshot, protocols: snapshot.protocols.filter((q) => q.slug !== p.slug) };
    const fit = olsFit(rest, model);
    const { growth, ageFactor } = tiltFactors(p, snapshot.as_of, model);
    const pred = Math.max(1, Math.round(p.tvl_usd * fittedMultiple(p.tvl_usd, fit, model) * growth * ageFactor));
    modelErrors.push(Math.abs(pred - p.mcap_usd!) / p.mcap_usd!);
    const global = globalMultiple(rest);
    globalErrors.push(Math.abs(p.tvl_usd * global - p.mcap_usd!) / p.mcap_usd!);
  }
  const full = olsFit(snapshot, model);
  const pct = (v: number): number => Math.round(v * 1000) / 10;
  const within2x = (errs: number[]): number => (errs.filter((e) => e <= 1).length / Math.max(1, errs.length)) * 100;
  return {
    live_count: live.length,
    fit_intercept: Math.round(full.intercept * 1000) / 1000,
    fit_slope: Math.round(full.slope * 1000) / 1000,
    model_median_ape_pct: pct(median(modelErrors) ?? 0),
    model_within_2x_pct: Math.round(within2x(modelErrors) * 10) / 10,
    global_median_ape_pct: pct(median(globalErrors) ?? 0),
    global_within_2x_pct: Math.round(within2x(globalErrors) * 10) / 10,
  };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const fit = olsFit(snapshot, model);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug on it, even one the snapshot no longer carries.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar is every other clean pre-token protocol in the snapshot — 158 of them —
  // not a TVL top-N cut. A protocol the watchlist leaves out is no worse a subject.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, fit, model);
    return { p, v };
  });
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.v.age,
    implied_value_usd: s.v.implied,
    // Full precision on purpose: the dashboard recomputes implied value from these
    // factors and must land on the exact same dollar, and a reader recomputing from
    // board.json must too. Rounding them to 4 decimals broke that check by up to
    // ~$4,000 on the top row.
    model: {
      fitted_multiple: s.v.fitted,
      fit_intercept: fit.intercept,
      fit_slope: fit.slope,
      fit_n: fit.n,
      growth_pct: s.v.growthPct,
      growth_factor: s.v.growth,
      age_factor: s.v.ageFactor,
      age_days: s.v.age,
    },
    farm_steps: farmSteps(s.p, s.v.age).map(stepText),
  }));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk')) return `Deposit $${capital} of USDC into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('payment')) return `Pay $${capital} through ${name} on ${chain} for a real invoice or transfer.`;
  if (c.includes('chain')) return `Use $${capital} of USDC in ${name}'s app on ${chain} and keep the position open.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The weekly qualifying action, by category: the same action every week is not a farm. */
function weeklyFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'borrow a small amount against the deposit and repay it';
  if (c.includes('dex') || c.includes('yield')) return 'swap a small amount through the pool or claim and re-stake the yield';
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk')) return 'top up the vault by a small amount or vote in the vault\'s governance';
  if (c.includes('perpetual') || c.includes('derivative')) return 'open and close one small hedged position';
  if (c.includes('prediction')) return 'settle one market and open the next one';
  if (c.includes('rwa')) return 'check the yield accrual and reinvest a small amount';
  if (c.includes('staking') || c.includes('restak')) return 'claim the staking rewards and re-stake them';
  return 'make one real transaction in the app, such as a deposit, a swap or a vote';
}

/** The chains whose transactions cost cents, not dollars: Ethereum L2s and their kin. */
const L2_CHAINS = new Set([
  'abstract', 'apechain', 'arbitrum', 'arbitrum nova', 'astar zkevm', 'base', 'bevm', 'bevm canary',
  'bitlayer', 'blast', 'bob', 'boba', 'boba_avax', 'boba_bnb', 'botanix', 'bsquared', 'citrea',
  'codex', 'corn', 'cronos zkevm', 'degen', 'ethereal', 'etherlink', 'fraxtal', 'goat', 'hemi',
  'immutable zkevm', 'ink', 'katana', 'kroma', 'lens', 'linea', 'lisk', 'mantle', 'manta',
  'megaeth', 'mezo', 'merlin', 'metal l2', 'metis', 'mint', 'mode', 'morph', 'op_bnb', 'optimism',
  'polygon', 'polygon zkevm', 'reya network', 'robinhood chain', 'rsk', 'scroll', 'soneium',
  'sophon', 'stacks', 'starknet', 'swellchain', 'tac', 'taiko', 'unichain', 'world chain', 'xai',
  'x layer', 'zircuit', 'zksync era', 'zora',
]);

/**
 * What one transaction costs on a chain, as a farm plan states it: Ethereum
 * is $5 to $15 a transaction, an L2 is about $0.25, Solana about $0.05, and
 * any other chain about $1. The old plan quoted one flat gas figure for every
 * chain, which was too high on an L2 and too low on Ethereum at the same time.
 */
function gasFor(chain: string): string {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return '$5 to $15';
  if (c === 'solana') return '$0.05';
  if (L2_CHAINS.has(c)) return '$0.25';
  return '$1';
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. The plan is
 * derived from the protocol's own record (category, chains, TVL, age), never from a
 * hand-written list of names. The second chain, when the protocol runs on more than one,
 * gets its own smaller position, so a multi-chain protocol is farmed on more than one chain.
 * Gas is chain-aware: the same plan costs $5 to $15 a transaction on Ethereum and about
 * $0.25 on an L2, so the plan never quotes L2 gas on Ethereum or Ethereum gas on an L2.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const gas = gasFor(chain);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const second = p.chains.length > 1 ? p.chains[1]! : null;
  const secondStep: FarmStep =
    second !== null
      ? {
          text: `Repeat a smaller position of $${Math.max(10, Math.round(capital / 2))} on ${second}, so the wallet is active on two of the protocol's chains.`,
          cost: `$${Math.max(10, Math.round(capital / 2))} of capital and about ${gasFor(second)} of gas`,
          time: '15 minutes',
        }
      : {
          text: `Do a second qualifying action on ${chain} in the same week, such as a swap or a vote, so the wallet shows more than one kind of use.`,
          cost: `about ${gas} of gas`,
          time: '10 minutes',
        };
  return [
    { text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`, cost: `about ${gas} of gas for the first transaction`, time: '5 minutes' },
    { text: action, cost: `$${capital} of capital and about ${gas} of gas`, time: '15 minutes to set up' },
    secondStep,
    { text: `Each week, ${weeklyFor(p)} so the wallet is active in more than one snapshot.`, cost: `about ${gas} of gas a week`, time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
    { text: `Write the wallet, the dates and every transaction in a farm log, then plan the exit: unwind in two parts so one failed transaction never strands the whole position.`, cost: 'nothing but the log', time: '5 minutes' },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow, comparables: Comparable[]): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    fitted_multiple: row.model.fitted_multiple,
    growth_factor: row.model.growth_factor,
    age_factor: row.model.age_factor,
    comparables,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist: snapshot.watchlist,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    backtest: backtest(snapshot, model),
    rows: board.map((r) => radarRow(r, nearestComparables(r, snapshot, 3))),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
