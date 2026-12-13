/**
 * market-data.mjs — Zero-API-Key Live OHLCV Market Data Fetcher
 * Supports Indonesian Stocks (IDX .JK via Yahoo Finance), Crypto (Binance Public API), and Global US Stocks.
 */

export const WATCHLIST = [
  // Indonesian Blue-Chip Stocks (IDX)
  { symbol: 'BBCA.JK', name: 'Bank Central Asia', market: 'IDX', currency: 'IDR' },
  { symbol: 'BBRI.JK', name: 'Bank Rakyat Indonesia', market: 'IDX', currency: 'IDR' },
  { symbol: 'BMRI.JK', name: 'Bank Mandiri', market: 'IDX', currency: 'IDR' },
  { symbol: 'TLKM.JK', name: 'Telkom Indonesia', market: 'IDX', currency: 'IDR' },
  { symbol: 'ASII.JK', name: 'Astra International', market: 'IDX', currency: 'IDR' },
  { symbol: 'BBNI.JK', name: 'Bank Negara Indonesia', market: 'IDX', currency: 'IDR' },
  { symbol: 'ANTM.JK', name: 'Aneka Tambang', market: 'IDX', currency: 'IDR' },
  { symbol: 'ICBP.JK', name: 'Indofood CBP', market: 'IDX', currency: 'IDR' },
  // Crypto (Binance Spot Public API)
  { symbol: 'BTCUSDT', name: 'Bitcoin / USDT', market: 'CRYPTO', currency: 'USD' },
  { symbol: 'ETHUSDT', name: 'Ethereum / USDT', market: 'CRYPTO', currency: 'USD' },
  { symbol: 'SOLUSDT', name: 'Solana / USDT', market: 'CRYPTO', currency: 'USD' },
  { symbol: 'BNBUSDT', name: 'BNB / USDT', market: 'CRYPTO', currency: 'USD' },
  // Global Tech (US)
  { symbol: 'NVDA', name: 'NVIDIA Corp', market: 'US', currency: 'USD' },
  { symbol: 'AAPL', name: 'Apple Inc', market: 'US', currency: 'USD' },
];

const CACHE = new Map();
const CACHE_TTL_MS = 60_000;

export function isCryptoSymbol(symbol) {
  return /^[A-Z0-9]{2,10}USDT$/i.test(String(symbol || '').trim());
}

export function normalizeSymbol(raw) {
  const s = String(raw || 'BBCA.JK').trim().toUpperCase();
  if (!/^[A-Z0-9.-]{1,16}$/.test(s)) {
    throw new Error(`Format ticker tidak valid: "${raw}"`);
  }
  return s;
}

async function fetchBinanceCandles(symbol, range = '6mo') {
  const limitMap = { '3mo': 90, '6mo': 180, '1y': 365 };
  const limit = limitMap[range] || 180;
  const url = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=1d&limit=${limit}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'QuantDesk-ID/1.0' } });
  if (!res.ok) throw new Error(`Binance API HTTP ${res.status} untuk ${symbol}`);
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length < 30) {
    throw new Error(`Data candle tidak cukup untuk ${symbol}`);
  }

  const candles = rows.map((r) => ({
    time: Number(r[0]),
    date: new Date(Number(r[0])).toISOString().slice(0, 10),
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[5]),
  }));

  const metaItem = WATCHLIST.find((w) => w.symbol === symbol);
  return {
    symbol,
    name: metaItem?.name || symbol,
    market: 'CRYPTO',
    currency: 'USD',
    source: 'Binance Public API (Live)',
    candles,
  };
}

async function fetchYahooCandles(symbol, range = '6mo') {
  const validRange = ['3mo', '6mo', '1y'].includes(range) ? range : '6mo';
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${validRange}&interval=1d`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      Accept: 'application/json',
    },
  });
  if (!res.ok) throw new Error(`Yahoo Finance HTTP ${res.status} untuk ${symbol}`);
  const json = await res.json();
  const result = json?.chart?.result?.[0];
  if (!result) throw new Error(`Ticker ${symbol} tidak ditemukan di Yahoo Finance`);

  const timestamps = result.timestamp || [];
  const q = result.indicators?.quote?.[0] || {};
  const candles = [];

  for (let i = 0; i < timestamps.length; i++) {
    const o = q.open?.[i];
    const h = q.high?.[i];
    const l = q.low?.[i];
    const c = q.close?.[i];
    const v = q.volume?.[i] ?? 0;
    if ([o, h, l, c].some((x) => x == null || Number.isNaN(x))) continue;
    candles.push({
      time: timestamps[i] * 1000,
      date: new Date(timestamps[i] * 1000).toISOString().slice(0, 10),
      open: Number(o),
      high: Number(h),
      low: Number(l),
      close: Number(c),
      volume: Number(v),
    });
  }

  if (candles.length < 30) {
    throw new Error(`Data candle historis terlalu sedikit untuk ${symbol}`);
  }

  const metaItem = WATCHLIST.find((w) => w.symbol === symbol);
  const currency = result.meta?.currency || (symbol.endsWith('.JK') ? 'IDR' : 'USD');
  const market = symbol.endsWith('.JK') ? 'IDX' : 'US';

  return {
    symbol,
    name: metaItem?.name || result.meta?.shortName || result.meta?.longName || symbol,
    market,
    currency,
    source: 'Yahoo Finance Public Chart API (Live)',
    candles,
  };
}

export async function fetchMarketData(rawSymbol, range = '6mo', { forceRefresh = false } = {}) {
  const symbol = normalizeSymbol(rawSymbol);
  const key = `${symbol}:${range}`;
  const cached = CACHE.get(key);
  if (!forceRefresh && cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  const data = isCryptoSymbol(symbol)
    ? await fetchBinanceCandles(symbol, range)
    : await fetchYahooCandles(symbol, range);

  CACHE.set(key, { ts: Date.now(), data });
  return data;
}
