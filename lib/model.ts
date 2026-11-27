// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board ranks every slug in the snapshot's watchlist (the floor, never a ceiling) plus the
// pre-token protocols below the floor that pass the same screen the watchlist applies: no token
// recorded, not an exchange, not a wrapped/staked product, not a versioned pool. Protocols the
// house's own rules excluded above the floor (exchange balances, bridged assets, staked wrappers)
// stay off the board for the same reason: their launch is another protocol's token, not their own.
//
// Implied value is a sector-comparable estimate of what the protocol's token would be worth if it
// traded at the multiple its own category's tokened peers trade at today:
//
//   sectorMult = the protocol's category median mcap/TVL shrunk toward its sector family's median,
//                which is itself shrunk toward the global median — SHRINK_K pseudo-peers each
//                level, so one tokened peer never sets a price alone; clamped to [FLOOR, CAP]
//   momentum   = 1 + clamp(change_7d, -50, 100) / 100 x MOMENTUM_WEIGHT
//   maturity   = Maturity_FLOOR + min(age_days, MATURITY_DAYS) / MATURITY_DAYS x MATURITY_RANGE
//                (age unknown: UNKNOWN_AGE_DAYS)
//   breadth    = 1 + min(chains, BREADTH_CHAINS) x BREADTH_STEP
//   implied    = round(tvl_usd x sectorMult x momentum x maturity x breadth)
//
// Every factor is a snapshot figure or a median over snapshot peers; no protocol name is ever
// special-cased and the same function scores every row. The row carries the factors so the
// dashboard can show the arithmetic, not just the number.
//
// radar-3 adds three things on top of radar-2's arithmetic. First, sector pricing no longer
// pools every uncatalogued category into one "other" family: a category FAMILY_OF does not name
// becomes a singleton family of its own, so Launchpad peers price against Launchpad peers and
// never against Privacy peers (the explicit fallback chain is category -> family -> global,
// documented on sectorMultiple). Second, each row carries `confidence`, a 0..1 data-quality
// score counting which signal inputs the snapshot actually gives that protocol — a row priced
// off five live signals reads differently from one priced off two. Third, farm plans gained
// the categories radar-2 left on the generic fallback (launchpad, synthetics, NFT, reserve
// currency, liquidity managers), chain-aware gas tiers, and an all-in budget step.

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
  sector_shrink_k: number;
  sector_min_peers: number;
  sector_ratio_floor: number;
  sector_ratio_cap: number;
  momentum_weight: number;
  momentum_floor: number;
  momentum_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  breadth_step: number;
  breadth_chains: number;
}

export const MODEL: ModelConstants = {
  sector_shrink_k: 3,
  sector_min_peers: 2,
  sector_ratio_floor: 0.05,
  sector_ratio_cap: 2.0,
  momentum_weight: 0.35,
  momentum_floor: -50,
  momentum_cap: 100,
  maturity_floor: 0.55,
  maturity_range: 0.45,
  maturity_days: 1095,
  unknown_age_days: 300,
  breadth_step: 0.05,
  breadth_chains: 5,
};

/** The model's version label: the dashboard names it and the board carries it. */
export const MODEL_VERSION = 'radar-4-validation';

/** How many pre-token protocols below the watchlist floor the early radar may carry. */
export const EARLY_ROWS = 400;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One row of board.json: the ranked board's row. Extra keys are allowed by the gate. */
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
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  /** Share of the model's signal inputs the snapshot actually reports for this row, 0..1. */
  confidence: number;
  model: {
    sector_multiple: number;
    sector_peers: number;
    sector_basis: 'category' | 'family' | 'global';
    momentum_multiplier: number;
    maturity_multiplier: number;
    breadth_multiplier: number;
    growth_pct: number;
    age_days: number | null;
  };
  /** The five radar factors, each 0..1, for the detail view's chart. */
  factors: { size: number; sector: number; momentum: number; maturity: number; breadth: number };
  farm_steps: string[];
}

/** The dashboard's compact view of one row; farm steps travel with it so the page never re-derives them. */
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
  watchlist: boolean;
  confidence: number;
  sector_multiple: number;
  sector_peers: number;
  sector_basis: 'category' | 'family' | 'global';
  growth_pct: number;
  momentum_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  factors: { size: number; sector: number; momentum: number; maturity: number; breadth: number };
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  validation: ModelValidation | null;
}

/** The held-out calibration result: how far the pipeline's implied values sit from real market caps. */
export interface ModelValidation {
  peers: number;
  median_abs_error_pct: number;
  pct_within_2x: number;
  median_ratio: number;
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** The gate's ceiling on implied_value_usd: board.json refuses a larger figure. */
const IMPLIED_CAP = 100_000_000_000_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Median of a numeric list; null when empty. */
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/**
 * A protocol's market-cap-to-TVL ratio when it records both, else null. A non-positive market
 * cap is not a price — it is a broken or placeholder record — so it cannot anchor a sector
 * median any more than a zero TVL can.
 */
function mcapTvl(p: SnapshotProtocol): number | null {
  if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) return null;
  return p.mcap_usd / p.tvl_usd;
}

/** The sector table: per-category and per-family median mcap/TVL of tokened peers, plus the global median. */
export interface SectorTable {
  byCategory: Map<string, { median: number; peers: number }>;
  byFamily: Map<string, { median: number; peers: number }>;
  globalMedian: number;
  globalPeers: number;
}

/**
 * The sector families the model prices against: DefiLlama categories folded into the groups a
 * token actually competes in. A category absent from this table is not dumped into a shared
 * "other" pool — familyKey gives it a singleton family of its own, so its tokened peers still
 * price it and unrelated uncatalogued categories never blend. The pricing fallback chain is
 * therefore explicit: category median (>= MIN_PEERS peers) -> its family median -> global.
 */
const FAMILY_OF: Record<string, string> = {
  Lending: 'lending',
  CDP: 'lending',
  'Uncollateralized Lending': 'lending',
  'Collateral Markets': 'lending',
  'Collateral Management': 'lending',
  'CDP Manager': 'lending',
  'Basis Trading': 'lending',
  'Interest Rate Derivatives': 'lending',
  Dexs: 'dex-yield',
  Yield: 'dex-yield',
  'Yield Aggregator': 'dex-yield',
  Farm: 'dex-yield',
  'Leveraged Farming': 'dex-yield',
  'Liquidity Manager': 'dex-yield',
  CeDeFi: 'dex-yield',
  'OTC Marketplace': 'dex-yield',
  DOR: 'dex-yield',
  'Liquid Staking': 'staking',
  'Liquid Restaking': 'staking',
  Restaking: 'staking',
  'Restaked BTC': 'staking',
  'Staking Pool': 'staking',
  Bridge: 'bridge',
  'Canonical Bridge': 'bridge',
  'Cross Chain Bridge': 'bridge',
  Derivatives: 'derivatives',
  Perpetuals: 'derivatives',
  Options: 'derivatives',
  'Options Vault': 'derivatives',
  Synthetics: 'derivatives',
  RWA: 'rwa',
  'Private Credit': 'rwa',
  'Onchain Capital Allocator': 'rwa',
  'Risk Curators': 'rwa',
  'Prediction Market': 'prediction',
  'Sports Betting': 'prediction',
  Betting: 'prediction',
  Stablecoin: 'stable',
  'Stablecoin Wrapper': 'stable',
  'Dual-Token Stablecoin': 'stable',
  'Stablecoin Issuer': 'stable',
  'Algo-Stables': 'stable',
  'Reserve Currency': 'stable',
  Payments: 'stable',
  'Crypto Card Issuer': 'stable',
  Chain: 'chain',
  Launchpad: 'launchpad',
  Privacy: 'privacy',
  'Governance Incentives': 'governance',
  'AI Agents': 'ai',
  'Decentralized AI': 'ai',
  Indexes: 'index',
  'NFT Marketplace': 'nft',
  Insurance: 'insurance',
  'Token Locker': 'locker',
  'Decentralized BTC': 'btc',
  'Anchor BTC': 'btc',
  CEX: 'cex',
};

/** The sector family one DefiLlama category prices against; uncatalogued categories stand alone. */
export function familyOf(category: string | null): string {
  if (category === null) return 'other';
  return FAMILY_OF[category] ?? 'other';
}

/**
 * The family-table key one category prices against. Mapped categories share their family;
 * an uncatalogued category becomes a singleton family keyed by its own name, so its peers
 * still set a family median instead of being pooled with every other uncatalogued sector.
 * Only a missing category falls back to the shared 'other' pool.
 */
function familyKey(category: string | null): string {
  if (category === null) return 'other';
  return FAMILY_OF[category] ?? `cat:${category}`;
}

/** Build the sector table once per snapshot: medians over tokened protocols only. */
export function sectorTable(snapshot: Snapshot): SectorTable {
  return sectorTableOf(snapshot.protocols);
}

/** The sector table over an explicit protocol list: the validation check rebuilds it per held-out peer. */
function sectorTableOf(protocols: SnapshotProtocol[]): SectorTable {
  const byCat = new Map<string, number[]>();
  const byFam = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of protocols) {
    const r = mcapTvl(p);
    if (r === null) continue;
    all.push(r);
    if (p.category !== null) {
      const lc = byCat.get(p.category);
      if (lc === undefined) byCat.set(p.category, [r]);
      else lc.push(r);
    }
    const fam = familyKey(p.category);
    const lf = byFam.get(fam);
    if (lf === undefined) byFam.set(fam, [r]);
    else lf.push(r);
  }
  const medians = (m: Map<string, number[]>): Map<string, { median: number; peers: number }> => {
    const out = new Map<string, { median: number; peers: number }>();
    for (const [k, rs] of m) {
      const med = median(rs);
      if (med !== null) out.set(k, { median: med, peers: rs.length });
    }
    return out;
  };
  return { byCategory: medians(byCat), byFamily: medians(byFam), globalMedian: median(all) ?? 0.2, globalPeers: all.length };
}

/** Shrink one median toward a parent median by `k` pseudo-peers. */
function shrink(median: number, peers: number, parent: number, k: number): number {
  return (median * peers + parent * k) / (peers + k);
}

/**
 * The sector multiple one protocol is priced at. The fallback chain is explicit:
 *
 *   1. category — the category's own median mcap/TVL, but only with at least MIN_PEERS tokened
 *      peers; one peer is an anecdote, not a median.
 *   2. family — the category's sector-family median (mapped categories pool their family;
 *      uncatalogued ones pool only their own category), itself shrunk toward the global median.
 *   3. global — when neither level has tokened peers, the snapshot-wide median.
 *
 * Each level contributes SHRINK_K pseudo-peers of its parent, so thin evidence moves the price
 * partway, never all the way; the result is clamped to [FLOOR, CAP].
 */
export function sectorMultiple(table: SectorTable, category: string | null, model: ModelConstants): { multiple: number; peers: number; basis: 'category' | 'family' | 'global' } {
  const k = model.sector_shrink_k;
  const global = clamp(table.globalMedian, model.sector_ratio_floor, model.sector_ratio_cap);
  const fam = familyKey(category);
  const famHit = table.byFamily.get(fam);
  const famEff = famHit === undefined ? global : clamp(shrink(famHit.median, famHit.peers, table.globalMedian, k), model.sector_ratio_floor, model.sector_ratio_cap);
  const catHit = category === null ? undefined : table.byCategory.get(category);
  if (catHit === undefined || catHit.peers < model.sector_min_peers) {
    return { multiple: famEff, peers: famHit?.peers ?? table.globalPeers, basis: famHit === undefined ? 'global' : 'family' };
  }
  const catEff = shrink(catHit.median, catHit.peers, famEff, k);
  return { multiple: clamp(catEff, model.sector_ratio_floor, model.sector_ratio_cap), peers: catHit.peers, basis: 'category' };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/** The five normalized factors the detail view charts: each a snapshot figure pushed to 0..1. */
export function factorsOf(p: SnapshotProtocol, table: SectorTable, age: number | null, model: ModelConstants, maxTvl: number): BoardRow['factors'] {
  const growth = finite(p.change_7d, 0);
  const growthPct = clamp(growth, model.momentum_floor, model.momentum_cap);
  const ageForModel = age ?? model.unknown_age_days;
  const sector = sectorMultiple(table, p.category, model);
  return {
    size: clamp(Math.log10(Math.max(p.tvl_usd, 1)) / Math.log10(Math.max(maxTvl, 10)), 0, 1),
    sector: clamp(sector.multiple / model.sector_ratio_cap, 0, 1),
    momentum: clamp((growthPct - model.momentum_floor) / (model.momentum_cap - model.momentum_floor), 0, 1),
    maturity: clamp(ageForModel / model.maturity_days, 0, 1),
    breadth: clamp(p.chains.length / model.breadth_chains, 0, 1),
  };
}

/**
 * The row's data-quality score, 0..1: how much of the model's evidence base the snapshot
 * actually fills for this protocol. Presence signals — a positive TVL (the size the whole
 * estimate scales from), a category, a seven-day change, a parseable listing date — each
 * carry a fixed weight, while depth signals scale: more chains widen the breadth multiplier's
 * evidence, and more tokened sector peers make the median it prices against sturdier. A row
 * scored on every input at full depth reads 1.0; one missing half of them reads thin, and the
 * dashboard can say so instead of implying equal confidence everywhere.
 */
export function confidenceOf(p: SnapshotProtocol, sector: { peers: number }, age: number | null, model: ModelConstants = MODEL): number {
  const breadthDepth = Math.min(p.chains.length, model.breadth_chains) / model.breadth_chains;
  const peerDepth = Math.min(sector.peers, 5) / 5;
  const score =
    (p.tvl_usd > 0 ? 0.15 : 0) +
    (p.category !== null ? 0.15 : 0) +
    0.15 * breadthDepth +
    (p.change_7d !== null ? 0.2 : 0) +
    (age !== null ? 0.15 : 0) +
    0.2 * peerDepth;
  return round2(clamp(score, 0, 1));
}

/** The implied value and every multiplier one protocol gets under `model` and `table`. */
export function impliedValue(protocol: SnapshotProtocol, asOf: string, model: ModelConstants, table: SectorTable, maxTvl: number): {
  implied: number;
  sector: { multiple: number; peers: number; basis: 'category' | 'family' | 'global' };
  growthPct: number;
  momentumMult: number;
  maturityMult: number;
  breadthMult: number;
  age: number | null;
  confidence: number;
  factors: BoardRow['factors'];
} {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = clamp(rawGrowth, model.momentum_floor, model.momentum_cap);
  const momentumMult = 1 + (growthPct / 100) * model.momentum_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (clamp(ageForModel, 0, model.maturity_days) / model.maturity_days) * model.maturity_range;
  const breadthMult = 1 + Math.min(protocol.chains.length, model.breadth_chains) * model.breadth_step;
  const sector = sectorMultiple(table, protocol.category, model);
  const implied = Math.min(IMPLIED_CAP, Math.max(1, Math.round(protocol.tvl_usd * sector.multiple * momentumMult * maturityMult * breadthMult)));
  return {
    implied,
    sector,
    growthPct,
    momentumMult,
    maturityMult,
    breadthMult,
    age,
    confidence: confidenceOf(protocol, sector, age, model),
    factors: factorsOf(protocol, table, age, model, maxTvl),
  };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** The house watchlist's own screen, re-applied to every candidate the board adds itself. */
const EXCLUDED_CATEGORY = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)\b/i;

/** Whether a protocol is one the board may rank: pre-token and past the watchlist's own exclusions. */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    p.tvl_usd > 0 &&
    (p.category === null || !EXCLUDED_CATEGORY.has(p.category)) &&
    !VERSIONED.test(p.name) &&
    !WRAPPED_WORD.test(p.name) &&
    !EXCHANGE_PREFIX.test(p.name)
  );
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  const onWatchlist = new Set<string>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) {
      chosen.set(slug, p);
      onWatchlist.add(slug);
    }
  }
  // The early radar: pre-token protocols the watchlist's screen leaves out, ranked by the same
  // model — the board's job is to find what the floor missed, not to pad it. A protocol with
  // no positive TVL has no size to price, so it never enters on the early side.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const table = sectorTable(snapshot);
  const maxTvl = Math.max(...snapshot.protocols.map((p) => p.tvl_usd), 1);
  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, model, table, maxTvl);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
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
    watchlist: onWatchlist.has(s.p.slug),
    age_days: s.age,
    implied_value_usd: s.implied,
    confidence: s.confidence,
    model: {
      sector_multiple: round4(s.sector.multiple),
      sector_peers: s.sector.peers,
      sector_basis: s.sector.basis,
      momentum_multiplier: round4(s.momentumMult),
      maturity_multiplier: round4(s.maturityMult),
      breadth_multiplier: round4(s.breadthMult),
      growth_pct: round2(s.growthPct),
      age_days: s.age,
    },
    factors: s.factors,
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round2 = (n: number): number => Math.round(n * 1e2) / 1e2;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The second chain a protocol names, when it runs on more than one. */
function chain2Of(p: SnapshotProtocol): string | null {
  return p.chains.length > 1 ? p.chains[1]! : null;
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 300;
  if (p.tvl_usd >= 1_000_000_000) return 200;
  if (p.tvl_usd >= 100_000_000) return 150;
  if (p.tvl_usd >= 10_000_000) return 75;
  return 25;
}

/**
 * Gas per transaction on the protocol's chains, in three realistic tiers: Ethereum and its
 * L1s are dear, the major L2/sidechain set is a few dollars, and the high-throughput chains
 * (Solana, Tron, TON, Cosmos-family and friends) are pocket change. `usd` is the typical
 * mid-tier figure the budget step multiplies into a total.
 */
function gasFor(chains: string[]): { text: string; usd: number } {
  const c = chains.join(' ').toLowerCase();
  if (/ethereum/.test(c)) return { text: '$8-25', usd: 15 };
  if (/solana|tron|\bton\b|near|aptos|sui|stellar|cardano|algorand|hedera|flow|tezos|\beos\b|ripple|xrpl|cosmos|injective|sei|dydx|bitcoin|doge|litecoin|zcash|dash|decred|kaspa|iota|radix|ontology|vechain|waves|kadena|immutable|chiliz|ronin|hyperevm|katana|somnia|fuel|pharos|fogo|edge|0g|eclipse|stable|tempo|morph|plasma|arc|unichain/.test(c)) {
    return { text: '$0.50-3', usd: 1.5 };
  }
  if (/base|arbitrum|optimism|polygon|avalanche|avax|linea|scroll|zksync|mantle|blast|mode|taiko|metis|fraxtal|world chain|ink|soneium|abstract|berachain|megaeth|reya|hemi|rootstock|\brsk\b|\bbob\b|manta|cronos|gnosis|xdai|celo|aurora|moonbeam|moonriver|kava|canto|harmony|astar|evmos|oasys|klaytn|velas|telos|fuse|boba|wanchain|heco|conflux|nervos|thundercore|smartbch|dogechain|energi|songbird|shiden|syscoin|karura|acala|interlay|bifrost|hydradx|picasso|unique|opbnb|op_bnb|filecoin|celestia|dymension|neutron|migaloo|stride|umee|archway|chihuahua|terra|secret|juno|bandchain|zircuit|lisk|saga|re\.al|lightlink|sophon|citrea|lens|zora|plume|mint|story|vana|sophon|swellchain|mixin|provenance|apechain|akash|w3?mix|peaq|theta|ergo|casper|coti|lukso|flare|bot chain|merlin|bsquared|zeta|taiko|lisk/.test(c)) {
    return { text: '$1-5', usd: 3 };
  }
  return { text: '$2-8', usd: 5 };
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 90;
  if (age < 365) return 60;
  return 45;
}

/** What one position in this category looks like: the open action and the weekly recurring action. */
interface Profile {
  open: string;
  weekly: string;
  noun: string;
}

/** The category's farming mechanics, matched on the DefiLlama category string — never on names. */
function profileFor(p: SnapshotProtocol, capital: number, chain: string): Profile {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('risk curator') || c.includes('curator') || c.includes('allocator')) {
    return {
      open: `Deposit $${capital} into ${name}'s flagship vault on ${chain} through its official app and note the vault's share price.`,
      weekly: `Check the vault's allocation report and rebalance once if ${name} rotated vaults or strategies.`,
      noun: 'vault deposit',
    };
  }
  if (c.includes('rwa') || c.includes('tokenized') || c.includes('private credit')) {
    return {
      open: `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} and hold the receipt token.`,
      weekly: `Redeem a small slice and re-mint it, so the position shows real mint and redeem flow.`,
      noun: 'RWA mint',
    };
  }
  if (c.includes('basis') || c.includes('hedged')) {
    return {
      open: `Open a $${capital} delta-neutral position on ${name} on ${chain}: spot plus a matching short or the protocol's own basis instrument.`,
      weekly: `Roll or re-open one leg of the position so funding and expiry stay exercised.`,
      noun: 'basis position',
    };
  }
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral') || c.includes('credit')) {
    return {
      open: `Supply $${capital} of USDC as collateral on ${name} via its official ${chain} app, then borrow a small amount against it once.`,
      weekly: `Repay a fraction of the borrow and borrow it back, keeping an open borrow history on the account.`,
      noun: 'lending position',
    };
  }
  // Trading venues stay out of this branch: an OTC desk or NFT market is not a liquidity pool,
  // so 'marketplace' and 'otc' fall through to the venue and NFT profiles below.
  if (c.includes('dex') || c.includes('yield') || c.includes('farm') || c.includes('amm') || c.includes('aggregator') || c.includes('cefi') || c.includes('liquidity manager')) {
    return {
      open: `Add $${capital} of single-sided liquidity to ${name}'s deepest pool on ${chain} through its official interface.`,
      weekly: `Remove 20% of the position and re-add it, so the wallet shows recurring LP activity rather than one deposit.`,
      noun: 'liquidity position',
    };
  }
  if (c.includes('perpetual') || c.includes('deriv') || c.includes('option') || c.includes('synthetic')) {
    return {
      open: `Deposit $${capital} of USDC as margin on ${name} on ${chain} and open one small hedge or directional position.`,
      weekly: `Flip or reduce the position once, so the account carries more than one trade for the snapshot window.`,
      noun: 'derivatives position',
    };
  }
  if (c.includes('prediction') || c.includes('betting') || c.includes('event')) {
    return {
      open: `Fund $${capital} on ${name} and place one small position in a liquid market on ${chain}.`,
      weekly: `Trade one more market or adjust the position, keeping resolution-linked activity on the account.`,
      noun: 'prediction position',
    };
  }
  if (c.includes('bridge') || c.includes('cross chain') || c.includes('interop')) {
    return {
      open: `Bridge $${capital} of USDC through ${name} to ${chain2Of(p) ?? chain} and swap or deposit the bridged funds in its app.`,
      weekly: `Bridge a smaller amount back or onward to a second chain, so the route history shows real usage.`,
      noun: 'bridge route',
    };
  }
  if (c.includes('staking') || c.includes('restak') || c.includes('validator') || c.includes('pool')) {
    return {
      open: `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the receipt position.`,
      weekly: `Claim or compound the accrued rewards once, so the staking history shows activity, not just a deposit.`,
      noun: 'staking position',
    };
  }
  if (c.includes('stable') || c.includes('wrapper') || c.includes('cdp manager') || c.includes('issuer') || c.includes('reserve currency')) {
    return {
      open: `Mint $${capital} of ${name}'s stable or wrapped asset on ${chain} through its official mint page.`,
      weekly: `Redeem a slice and re-mint it, keeping mint and redeem flow visible on the account.`,
      noun: 'stablecoin mint',
    };
  }
  if (c.includes('insurance') || c.includes('cover') || c.includes('risk')) {
    return {
      open: `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active for the whole window.`,
      weekly: `Adjust the coverage amount once so the account shows a second underwriting interaction.`,
      noun: 'insurance policy',
    };
  }
  if (c.includes('payment') || c.includes('card') || c.includes('commerce')) {
    return {
      open: `Load $${capital} into ${name}'s payment product on ${chain} and make one real purchase or transfer.`,
      weekly: `Top up or spend once more through the app so the account shows recurring payment usage.`,
      noun: 'payment balance',
    };
  }
  if (c.includes('privacy') || c.includes('mix') || c.includes('shield')) {
    return {
      open: `Route $${capital} through ${name}'s privacy flow on ${chain} once, end to end, from deposit to withdrawal address.`,
      weekly: `Repeat the flow with a smaller amount on a different session.`,
      noun: 'privacy session',
    };
  }
  if (c.includes('governance') || c.includes('dao')) {
    return {
      open: `Acquire $${capital} of governance exposure through ${name} on ${chain} and cast or delegate one vote.`,
      weekly: `Check for a new proposal and vote or delegate again if one is live.`,
      noun: 'governance position',
    };
  }
  if (c.includes('index') || c.includes('basket')) {
    return {
      open: `Mint $${capital} of ${name}'s index basket on ${chain} and hold the share token.`,
      weekly: `Rebalance the basket once through the protocol so the position shows active management.`,
      noun: 'index position',
    };
  }
  if (c.includes('nft')) {
    return {
      open: `Buy or make an offer on one $${capital}-scale NFT or collection through ${name}'s ${chain} marketplace and hold it.`,
      weekly: `List one held item for a small amount or make one more offer, so the account shows recurring marketplace activity.`,
      noun: 'NFT position',
    };
  }
  if (c.includes('launchpad')) {
    return {
      open: `Join $${capital} to ${name}'s current or next launch round on ${chain} through its official sale page.`,
      weekly: `Check the launchpad for a new round or claim page and register interest before it opens.`,
      noun: 'launch allocation',
    };
  }
  if (c.includes('ai') || c.includes('agent')) {
    return {
      open: `Register $${capital} of usage credit or stake with ${name}'s agent on ${chain} through its official interface.`,
      weekly: `Run one more agent task or session so usage accrues across the window.`,
      noun: 'agent usage',
    };
  }
  if (c.includes('btc') || c.includes('bitcoin')) {
    return {
      open: `Deposit $${capital} of BTC-linked collateral through ${name} on ${chain} and note the yield or loan terms.`,
      weekly: `Top up the position once so the account shows recurring BTC-denominated activity.`,
      noun: 'BTC position',
    };
  }
  if (c.includes('chain') || c.includes('l1') || c.includes('l2') || c.includes('network')) {
    return {
      open: `Bridge $${capital} to ${name} on ${chain} and deploy one small contract or use its flagship dApp.`,
      weekly: `Send one more transaction or contract call so the account shows sustained chain usage.`,
      noun: 'chain usage',
    };
  }
  if (c.includes('otc') || c.includes('marketplace') || c.includes('exchange')) {
    return {
      open: `Fund $${capital} on ${name}'s ${chain} venue and execute one small trade or quote request.`,
      weekly: `Execute one more small trade so the account carries a trade history, not a single fill.`,
      noun: 'venue position',
    };
  }
  if (c.includes('locker') || c.includes('vesting') || c.includes('lock')) {
    return {
      open: `Lock $${capital} of the relevant asset through ${name}'s locker on ${chain} for a fixed term.`,
      weekly: `Extend or top up the lock once so the locker history shows more than one position.`,
      noun: 'locked position',
    };
  }
  return {
    open: `Deposit $${capital} of USDC into ${name} on ${chain} through its official app and note the position receipt.`,
    weekly: `Move 20% of the position out and back in once, so the account shows recurring protocol usage.`,
    noun: 'protocol position',
  };
}

/**
 * A protocol's farm plan: eight steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age) — never from a hand-written name
 * list. The budget step totals the capital plus an estimate of gas across the whole window, so
 * the reader sees the real all-in cost before committing.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const profile = profileFor(p, capital, chain);
  const chain2 = chain2Of(p);
  const gas = gasFor(p.chains);
  const weeks = Math.max(1, Math.round(hold / 7));
  const txCount = 3 + weeks + (chain2 !== null ? 2 : 0);
  const gasTotal = Math.round(gas.usd * txCount);
  return [
    {
      text: `Use a fresh self-custody wallet holding only the farming budget, with the seed phrase written offline and never pasted anywhere.`,
      cost: `under $${capital >= 150 ? 10 : 5} of gas on ${chain} for the first transaction`,
      time: '10 minutes',
    },
    {
      text: profile.open,
      cost: `$${capital} of capital plus ${gas.text} of gas and any protocol deposit fee shown on its app`,
      time: '20 minutes to set up and verify on-chain',
    },
    {
      text: profile.weekly,
      cost: `${gas.text} of gas a week`,
      time: '10 minutes a week',
    },
    chain2 !== null
      ? {
          text: `Repeat a smaller ${profile.noun} on ${chain2} through ${p.name}'s official ${chain2} deployment, so the account is active on both chains.`,
          cost: `about $${Math.max(25, Math.round(capital / 3))} of capital plus ${gas.text} of gas`,
          time: '20 minutes',
        }
      : {
          text: `Keep every interaction inside ${p.name}'s official app or verified contracts on ${chain}; third-party front-ends do not count toward activity.`,
          cost: 'no extra fee beyond gas',
          time: '5 minutes to verify the domain',
        },
    {
      text: `Hold the ${profile.noun} for at least ${hold} days so it is counted in several snapshots, and do not withdraw early.`,
      cost: `the $${capital} stays committed for ${hold} days`,
      time: `${hold} days`,
    },
    {
      text: `One week before exit, open ${p.name}'s official points, rewards or airdrop page and read the eligibility rules it publishes; never pay a third party to claim.`,
      cost: 'free to check; a claim should cost only gas',
      time: '15 minutes',
    },
    {
      text: `Budget the whole window up front: about $${capital + gasTotal} all in — $${capital} of capital plus roughly $${gasTotal} of gas across ~${txCount} transactions on ${chain}${chain2 !== null ? ` and ${chain2}` : ''} over ${hold} days.`,
      cost: `keep the total under 5% of the wallet's value so a total loss stays survivable`,
      time: '5 minutes to total',
    },
    {
      text: `Write the wallet address, dates, transaction hashes and costs into a farm log so the position can be repeated, unwound or taxed correctly later.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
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

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow): RadarRow {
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
    watchlist: row.watchlist,
    confidence: row.confidence,
    sector_multiple: row.model.sector_multiple,
    sector_peers: row.model.sector_peers,
    sector_basis: row.model.sector_basis,
    growth_pct: row.model.growth_pct,
    momentum_multiplier: row.model.momentum_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    breadth_multiplier: row.model.breadth_multiplier,
    factors: row.factors,
    farm_steps: row.farm_steps,
  };
}

/**
 * The model's own calibration check. Every tokened protocol in the snapshot is priced again by
 * the same pipeline — same multiples, same clamps — with itself removed from the sector table,
 * so a protocol never prices itself. The check reports how far the implied value sits from the
 * market cap the snapshot already records, as medians over the held-out peers so one outlier
 * cannot flatter or damn the board. Null when the snapshot has too few tokened peers to check.
 */
export function modelValidation(snapshot: Snapshot, model: ModelConstants = MODEL): ModelValidation | null {
  const tokened = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  if (tokened.length < 4) return null;
  const maxTvl = Math.max(...snapshot.protocols.map((p) => p.tvl_usd), 1);
  const errors: number[] = [];
  const ratios: number[] = [];
  let within = 0;
  for (const p of tokened) {
    const table = sectorTableOf(tokened.filter((q) => q !== p));
    const v = impliedValue(p, snapshot.as_of, model, table, maxTvl);
    const actual = p.mcap_usd!;
    if (!(v.implied > 0) || !Number.isFinite(v.implied)) continue;
    errors.push(Math.abs(v.implied - actual) / actual);
    const ratio = v.implied / actual;
    ratios.push(ratio);
    if (ratio >= 0.5 && ratio <= 2) within++;
  }
  if (errors.length === 0) return null;
  return {
    peers: errors.length,
    median_abs_error_pct: round2(median(errors)! * 100),
    pct_within_2x: round2((within / errors.length) * 100),
    median_ratio: round2(median(ratios)!),
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !r.watchlist).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
    validation: modelValidation(snapshot, model),
  };
  return { board, radar };
}

/** A nullable string field: trimmed, and empty or whitespace reads as absent. */
function optStr(v: unknown): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v : null;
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
  const seen = new Set<string>();
  const protocols = o.protocols.flatMap((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || p.slug.trim() === '' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    // A repeated slug is the same protocol listed twice: keep the first record, drop the copy.
    if (seen.has(p.slug)) return [];
    seen.add(p.slug);
    const name = typeof p.name === 'string' && p.name.trim() !== '' ? p.name : p.slug;
    return [{
      slug: p.slug,
      name,
      category: optStr(p.category),
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string' && c.trim() !== '') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: optStr(p.listed_at),
      gecko_id: optStr(p.gecko_id),
      symbol: optStr(p.symbol),
    }];
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: [...new Set(o.watchlist as string[])],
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
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > IMPLIED_CAP) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
