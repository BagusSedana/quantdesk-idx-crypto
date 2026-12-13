#!/usr/bin/env node
/**
 * server.mjs — QuantDesk ID (Clean Light SaaS IDX & Crypto Quant Terminal)
 * Localhost-only server at http://127.0.0.1:4820 — zero dependencies, zero paid API keys.
 *
 * Features:
 * - Real live OHLCV candles from Yahoo Finance (IDX .JK / US) & Binance Public API (Crypto)
 * - Interactive SVG Candlestick chart with EMA20, EMA50, Fair Value Gaps (FVG), Order Blocks & BOS/CHoCH
 * - Live Watchlist Screener (IDX Blue Chips, Crypto, US Tech) + custom ticker search
 * - Walk-forward 1-Year Strategy Backtester (EMA Pullback + RSI + ATR RR 1:2, 0.15% fee)
 * - 1-Click Copy AI Analyst Prompt & Export Backtest CSV
 */

import http from 'node:http';
import { WATCHLIST, fetchMarketData, normalizeSymbol } from './lib/market-data.mjs';
import { analyzeMarket } from './lib/smc-indicators.mjs';
import { runBacktest, buildAiAnalystPrompt } from './lib/backtester.mjs';

const PORT = Number(process.env.QUANTDESK_PORT || 4820);

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

async function analyzeSymbolFull(symbol, range = '6mo', forceRefresh = false) {
  const data = await fetchMarketData(symbol, range, { forceRefresh });
  const analysis = analyzeMarket(data);
  const backtest = runBacktest(data.candles, analysis.series);
  const aiPrompt = buildAiAnalystPrompt(analysis, backtest);
  return {
    candles: data.candles,
    summary: analysis.summary,
    series: analysis.series,
    smc: analysis.smc,
    backtest,
    aiPrompt,
  };
}

async function scanWatchlist(market = 'ALL', range = '6mo') {
  const list = market === 'ALL' ? WATCHLIST : WATCHLIST.filter((w) => w.market === market);
  const settled = await Promise.all(
    list.map(async (item) => {
      try {
        const data = await fetchMarketData(item.symbol, range);
        const analysis = analyzeMarket(data);
        const bt = runBacktest(data.candles, analysis.series);
        return {
          ok: true,
          ...analysis.summary,
          activeFvgCount: analysis.smc.activeFvgs.length,
          btNetReturnPct: bt.netReturnPct,
          btWinRatePct: bt.winRatePct,
        };
      } catch (err) {
        return { ok: false, symbol: item.symbol, name: item.name, market: item.market, error: err.message };
      }
    })
  );
  return settled;
}

const INDEX_HTML = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>QuantDesk ID — Live IDX &amp; Crypto SMC Terminal</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  :root {
    --canvas: #F7F8FA;
    --surface: #FFFFFF;
    --ink: #111214;
    --ink-soft: #27272A;
    --muted: #71717A;
    --subtle: #A1A1AA;
    --line: #ECEEF2;
    --line-strong: #E2E5EC;
    --violet: #7C3AED;
    --blue: #2563EB;
    --green: #10B981;
    --green-bg: #ECFDF5;
    --red: #EF4444;
    --red-bg: #FEF2F2;
    --amber: #D97706;
    --amber-bg: #FFFBEB;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html { overflow-x: clip; }
  body {
    min-height: 100vh;
    background: var(--canvas);
    color: var(--ink);
    font-family: 'Inter', 'Segoe UI', system-ui, sans-serif;
    font-size: 14px;
    -webkit-font-smoothing: antialiased;
    overflow-x: clip;
  }
  .app {
    display: grid;
    grid-template-columns: 228px minmax(0, 1fr);
    min-height: 100vh;
    align-items: start;
  }
  @media (max-width: 1180px) { .app { grid-template-columns: 200px minmax(0, 1fr); } }
  @media (max-width: 880px) { .app { grid-template-columns: minmax(0, 1fr); } .sidebar { display: none; } }

  /* SIDEBAR (Salleist Light SaaS Aesthetic) */
  .sidebar {
    background: var(--surface);
    border-right: 1px solid var(--line);
    padding: 20px 14px 16px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    position: sticky;
    top: 0;
    height: 100vh;
    overflow-y: auto;
  }
  .brand { display: flex; align-items: center; gap: 11px; padding: 4px 10px 22px; }
  .brand-name { font-size: 18px; font-weight: 700; letter-spacing: -0.03em; color: var(--ink); }
  .nav { display: flex; flex-direction: column; gap: 4px; }
  .nav-item {
    display: flex; align-items: center; gap: 11px;
    padding: 10px 13px; border-radius: 11px; border: none; background: transparent;
    color: #52525B; font-family: inherit; font-size: 13.5px; font-weight: 500;
    cursor: pointer; text-align: left; transition: background .14s, color .14s;
  }
  .nav-item:hover { background: #F4F5F7; color: var(--ink); }
  .nav-item.active { background: var(--ink); color: #FFFFFF; font-weight: 600; box-shadow: 0 6px 16px rgba(17,18,20,0.14); }
  .nav-item svg { width: 17px; height: 17px; flex-shrink: 0; }
  .nav-sep { height: 1px; background: var(--line); margin: 12px 10px; }

  .side-cta {
    background: var(--ink); color: #FFFFFF; border-radius: 16px;
    padding: 17px 15px; display: flex; flex-direction: column; gap: 9px;
  }
  .side-cta-icon {
    width: 34px; height: 34px; border-radius: 10px;
    background: rgba(255,255,255,0.11); display: flex; align-items: center; justify-content: center;
  }
  .side-cta h3 { font-size: 14.5px; font-weight: 600; }
  .side-cta p { font-size: 12px; line-height: 1.48; color: #A1A1AA; }
  .side-cta button {
    margin-top: 3px; width: 100%; padding: 9px 12px; border-radius: 10px;
    border: 1px solid rgba(255,255,255,0.14); background: #27272A; color: #FFFFFF;
    font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer;
  }
  .side-cta button:hover { background: #3F3F46; }

  /* TOPBAR */
  .shell { display: flex; flex-direction: column; min-width: 0; }
  .topbar {
    height: 66px; background: var(--surface); border-bottom: 1px solid var(--line);
    padding: 0 28px; display: flex; align-items: center; justify-content: space-between;
    gap: 16px; position: sticky; top: 0; z-index: 12;
  }
  .search-form { position: relative; width: 100%; max-width: 360px; }
  .search-form svg { position: absolute; left: 13px; top: 50%; transform: translateY(-50%); width: 16px; height: 16px; color: var(--subtle); }
  .search-input {
    width: 100%; height: 39px; padding: 0 60px 0 38px; border-radius: 11px;
    border: 1px solid var(--line); background: #F9FAFB; font-family: inherit; font-size: 13.5px; color: var(--ink); outline: none;
  }
  .search-input:focus { border-color: #CBD5E1; background: #FFFFFF; }
  .kbd {
    position: absolute; right: 10px; top: 50%; transform: translateY(-50%);
    font-size: 11px; font-weight: 600; color: var(--muted); background: #FFFFFF;
    border: 1px solid var(--line); border-radius: 6px; padding: 2px 6px;
  }
  .top-right { display: flex; align-items: center; gap: 12px; }
  .live-chip {
    display: inline-flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 600;
    color: #059669; background: var(--green-bg); border: 1px solid #A7F3D0;
    padding: 6px 11px; border-radius: 999px; white-space: nowrap;
  }
  .live-dot { width: 7px; height: 7px; border-radius: 99px; background: var(--green); }
  .profile { display: flex; align-items: center; gap: 10px; }
  .avatar {
    width: 35px; height: 35px; border-radius: 99px; background: var(--ink); color: #FFFFFF;
    font-size: 12.5px; font-weight: 700; display: flex; align-items: center; justify-content: center;
  }
  .profile-name { font-size: 13px; font-weight: 600; }
  .profile-sub { font-size: 11.5px; color: var(--muted); }

  /* MAIN */
  .main {
    padding: 24px 28px 56px; max-width: 1320px; width: 100%; margin: 0 auto;
    display: flex; flex-direction: column; gap: 20px;
  }
  @media (max-width: 1180px) { .topbar { padding: 0 20px; } .main { padding: 20px 20px 56px; } }

  .hero-row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px; }
  .ticker-head { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
  .ticker-head h1 { font-size: 25px; font-weight: 700; letter-spacing: -0.025em; }
  .price-big { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .chg-pill { font-size: 12.5px; font-weight: 700; padding: 4px 10px; border-radius: 999px; white-space: nowrap; }
  .chg-up { background: var(--green-bg); color: #059669; }
  .chg-dn { background: var(--red-bg); color: #DC2626; }
  .hero-sub { font-size: 13px; color: var(--muted); margin-top: 4px; }

  .controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .seg { display: inline-flex; background: #FFFFFF; border: 1px solid var(--line); border-radius: 10px; padding: 3px; }
  .seg button {
    border: none; background: transparent; padding: 6px 11px; border-radius: 7px;
    font-family: inherit; font-size: 12.5px; font-weight: 600; color: var(--muted); cursor: pointer;
  }
  .seg button.active { background: var(--ink); color: #FFFFFF; }
  .btn-solid {
    height: 38px; padding: 0 16px; border-radius: 10px; border: none; background: var(--ink); color: #FFFFFF;
    font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 7px;
  }
  .btn-solid:hover { opacity: 0.9; }
  .btn-outline {
    height: 36px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--line-strong);
    background: var(--surface); color: var(--ink-soft); font-family: inherit; font-size: 12.5px;
    font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
  }
  .btn-outline:hover { background: #F4F5F7; }
  .btn-outline.active { background: #EEF2FF; border-color: #C7D2FE; color: #3730A3; }

  /* 3 KPI CARDS */
  .kpi-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
  @media (max-width: 860px) { .kpi-grid { grid-template-columns: 1fr; } }
  .kpi-card {
    background: var(--surface); border: 1px solid var(--line); border-radius: 16px;
    padding: 19px 21px; display: flex; flex-direction: column; gap: 12px;
  }
  .kpi-card.dark { background: var(--ink); border-color: var(--ink); color: #FFFFFF; box-shadow: 0 14px 32px rgba(17,18,20,0.14); }
  .kpi-top { display: flex; justify-content: space-between; align-items: center; }
  .kpi-label { font-size: 13px; font-weight: 500; color: var(--muted); }
  .kpi-card.dark .kpi-label { color: #D4D4D8; }
  .kpi-icon {
    width: 34px; height: 34px; border-radius: 10px; border: 1px solid var(--line); background: #F9FAFB;
    display: flex; align-items: center; justify-content: center; color: var(--ink);
  }
  .kpi-card.dark .kpi-icon { background: #FFFFFF; border-color: #FFFFFF; }
  .kpi-val { font-size: 27px; font-weight: 700; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; line-height: 1.15; }
  .kpi-sub { font-size: 12.5px; color: var(--muted); display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .kpi-card.dark .kpi-sub { color: #A1A1AA; }
  .pos { color: var(--green); font-weight: 600; }
  .neg { color: var(--red); font-weight: 600; }
  .neu { color: var(--amber); font-weight: 600; }

  /* MIDDLE SPLIT: CANDLESTICK CHART LEFT + SCREENER RIGHT */
  .mid-grid { display: grid; grid-template-columns: minmax(0, 1.48fr) minmax(0, 1fr); gap: 18px; }
  @media (max-width: 1120px) { .mid-grid { grid-template-columns: 1fr; } }
  .card {
    background: var(--surface); border: 1px solid var(--line); border-radius: 16px;
    padding: 20px 22px; display: flex; flex-direction: column; gap: 15px; min-width: 0;
  }
  .card-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
  .card-title { font-size: 15.5px; font-weight: 600; letter-spacing: -0.015em; }
  .toggles { display: flex; gap: 6px; flex-wrap: wrap; }
  .tog {
    padding: 5px 10px; border-radius: 8px; border: 1px solid var(--line); background: #FFFFFF;
    font-family: inherit; font-size: 11.5px; font-weight: 600; color: var(--muted); cursor: pointer;
  }
  .tog.on { background: #F4F5F7; border-color: #D4D4D8; color: var(--ink); }

  /* INTERACTIVE CANDLESTICK CHART */
  .chart-meta {
    display: flex; flex-wrap: wrap; gap: 14px; font-size: 12px; color: var(--muted);
    background: #F9FAFB; border: 1px solid var(--line); border-radius: 10px; padding: 8px 12px;
    font-variant-numeric: tabular-nums;
  }
  .chart-meta b { color: var(--ink); }
  .chart-box { position: relative; width: 100%; height: 320px; user-select: none; }
  .chart-box svg { width: 100%; height: 100%; display: block; }
  .chart-x { display: flex; justify-content: space-between; font-size: 11px; color: var(--subtle); padding: 0 4px 0 46px; }

  /* WATCHLIST SCREENER RIGHT */
  .watchlist { display: flex; flex-direction: column; gap: 6px; max-height: 365px; overflow-y: auto; padding-right: 4px; }
  .wl-row {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 10px 12px; border-radius: 11px; border: 1px solid transparent; cursor: pointer;
    transition: background .12s, border-color .12s;
  }
  .wl-row:hover { background: #F9FAFB; border-color: var(--line); }
  .wl-row.active { background: #F4F5F7; border-color: #D4D4D8; }
  .wl-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .wl-badge {
    width: 36px; height: 36px; border-radius: 10px; font-size: 11px; font-weight: 700;
    display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  }
  .wl-badge.IDX { background: #EEF2FF; color: #3730A3; }
  .wl-badge.CRYPTO { background: #FFFBEB; color: #B45309; }
  .wl-badge.US { background: #ECFDF5; color: #047857; }
  .wl-sym { font-size: 13.5px; font-weight: 700; color: var(--ink); }
  .wl-name { font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 140px; }
  .wl-right { text-align: right; font-variant-numeric: tabular-nums; flex-shrink: 0; }
  .wl-price { font-size: 13px; font-weight: 700; color: var(--ink); }
  .wl-sub { font-size: 11.5px; display: flex; gap: 6px; justify-content: flex-end; margin-top: 2px; }

  /* BOTTOM TABLE */
  .table-wrap { width: 100%; overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 12px; font-weight: 500; color: var(--muted); padding: 11px 12px; border-bottom: 1px solid var(--line); white-space: nowrap; }
  td { padding: 12px; border-bottom: 1px solid var(--line); font-size: 13px; color: var(--ink-soft); font-variant-numeric: tabular-nums; white-space: nowrap; }
  tr:last-child td { border-bottom: none; }
  .pill { display: inline-flex; padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600; white-space: nowrap; }
  .pill-win { background: var(--green-bg); color: #059669; }
  .pill-loss { background: var(--red-bg); color: #DC2626; }
  .pill-neu { background: #F4F5F7; color: #52525B; }

  .disclaimer {
    background: #FFFFFF; border: 1px solid var(--line); border-radius: 12px; padding: 12px 16px;
    font-size: 12px; color: var(--muted); line-height: 1.5;
  }

  /* MODAL */
  .modal-bg {
    position: fixed; inset: 0; background: rgba(17,18,20,0.42); backdrop-filter: blur(4px);
    display: none; align-items: center; justify-content: center; padding: 20px; z-index: 40;
  }
  .modal-bg.open { display: flex; }
  .modal {
    background: #FFFFFF; border: 1px solid var(--line); border-radius: 18px;
    width: 100%; max-width: 720px; max-height: 88vh; overflow-y: auto;
    box-shadow: 0 24px 64px rgba(17,18,20,0.22);
  }
  .modal-head { padding: 18px 22px; border-bottom: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center; }
  .modal-head h2 { font-size: 16px; font-weight: 700; }
  .modal-close { width: 32px; height: 32px; border-radius: 8px; border: 1px solid var(--line); background: #FFF; cursor: pointer; font-size: 17px; }
  .modal-body { padding: 20px 22px; display: flex; flex-direction: column; gap: 14px; }
  .prompt-pre {
    background: #F9FAFB; border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px;
    font-family: Consolas, monospace; font-size: 12px; line-height: 1.58; color: var(--ink-soft);
    white-space: pre-wrap; max-height: 54vh; overflow-y: auto;
  }
  .toast {
    position: fixed; bottom: 24px; right: 24px; background: var(--ink); color: #FFF;
    font-size: 13px; font-weight: 600; padding: 11px 18px; border-radius: 12px;
    box-shadow: 0 12px 30px rgba(17,18,20,0.22); display: none; z-index: 60;
  }
</style>
</head>
<body>
<div class="app">
  <aside class="sidebar">
    <div>
      <div class="brand">
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
          <rect x="2" y="2" width="24" height="24" rx="7" fill="#111214"/>
          <path d="M8 18V12M14 20V8M20 16V10" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
          <circle cx="14" cy="8" r="2.2" fill="#10B981"/>
        </svg>
        <span class="brand-name">QuantDesk ID</span>
      </div>
      <nav class="nav" id="sideNav">
        <button class="nav-item active" data-market="ALL">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
          Overview Market
        </button>
        <button class="nav-item" data-market="IDX">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>
          Saham IDX (.JK)
        </button>
        <button class="nav-item" data-market="CRYPTO">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M9.5 9h4a2 2 0 0 1 0 4h-4m0 0h4.5a2 2 0 0 1 0 4H9.5m0-8v8"/></svg>
          Crypto Live
        </button>
        <button class="nav-item" data-market="US">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
          Saham Global US
        </button>
        <div class="nav-sep"></div>
        <button class="nav-item" id="navBacktest">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="M18 9l-5 5-4-4-3 3"/></svg>
          Backtest 1 Tahun
        </button>
        <button class="nav-item" id="navPrompt">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          AI Analyst Prompt
        </button>
      </nav>
    </div>

    <div class="side-cta">
      <div class="side-cta-icon">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2"><path d="M21 12a9 9 0 1 1-6.219-8.56"/><polyline points="21 3 21 9 15 9"/></svg>
      </div>
      <h3>Scan Live IDX &amp; Crypto</h3>
      <p>Tarik data candle real-time Yahoo &amp; Binance tanpa API key berbayar.</p>
      <button id="sideScanBtn">Refresh Screener Live</button>
    </div>
  </aside>

  <div class="shell">
    <header class="topbar">
      <form class="search-form" id="searchForm">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input id="tickerInput" class="search-input" type="text" placeholder="Ketik ticker (BBCA.JK, BBRI.JK, BTCUSDT, NVDA) lalu Enter...">
        <span class="kbd">⌘K</span>
      </form>
      <div class="top-right">
        <span class="live-chip"><span class="live-dot"></span>Live Market Data · Rp0</span>
        <div class="profile">
          <div class="avatar">BS</div>
          <div>
            <div class="profile-name">Bagus Sedana</div>
            <div class="profile-sub">@bgsedana · QuantDesk</div>
          </div>
        </div>
      </div>
    </header>

    <main class="main">
      <section class="hero-row">
        <div>
          <div class="ticker-head">
            <h1 id="heroTitle">BBCA.JK — Bank Central Asia</h1>
            <span class="price-big" id="heroPrice">Memuat...</span>
            <span class="chg-pill chg-up" id="heroChg">0.00%</span>
          </div>
          <p class="hero-sub" id="heroMeta">Mengambil data pasar real-time dari Yahoo Finance / Binance...</p>
        </div>
        <div class="controls">
          <div class="seg" id="rangeSeg">
            <button data-range="3mo">3B</button>
            <button data-range="6mo" class="active">6B</button>
            <button data-range="1y">1T</button>
          </div>
          <button class="btn-outline" id="btnExportCsv">Export CSV</button>
          <button class="btn-solid" id="btnOpenPrompt">Copy AI Analyst Prompt</button>
        </div>
      </section>

      <!-- 3 KPI CARDS -->
      <section class="kpi-grid">
        <div class="kpi-card dark">
          <div class="kpi-top">
            <span class="kpi-label">Quant &amp; SMC Structure</span>
            <div class="kpi-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/></svg></div>
          </div>
          <div class="kpi-val" id="kpiScore">--/100</div>
          <div class="kpi-sub"><span class="pos" id="kpiBias">--</span> <span id="kpiSmcMeta">Struktur BOS/CHoCH &amp; FVG</span></div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Backtest Historis (RR 1:2)</span>
            <div class="kpi-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="M18 9l-5 5-4-4-3 3"/></svg></div>
          </div>
          <div class="kpi-val" id="kpiBtReturn">--%</div>
          <div class="kpi-sub"><span class="pos" id="kpiBtWin">WinRate --%</span> <span id="kpiBtDd">Max DD --% · Fee 0.15%</span></div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">RSI (14) &amp; ATR Risk Sizing</span>
            <div class="kpi-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg></div>
          </div>
          <div class="kpi-val" id="kpiRsi">RSI --</div>
          <div class="kpi-sub"><span id="kpiRiskLevels">SL: -- · TP: --</span></div>
        </div>
      </section>

      <!-- MIDDLE SPLIT: CANDLESTICK CHART LEFT + SCREENER RIGHT -->
      <section class="mid-grid">
        <div class="card">
          <div class="card-head">
            <h2 class="card-title">Candlestick Live + Smart Money Concepts</h2>
            <div class="toggles" id="overlayToggles">
              <button class="tog on" data-ov="ema">EMA 20/50</button>
              <button class="tog on" data-ov="fvg">FVG Zone</button>
              <button class="tog on" data-ov="ob">Order Block</button>
              <button class="tog on" data-ov="bos">BOS/CHoCH</button>
            </div>
          </div>
          <div class="chart-meta" id="hoverOhlc">Arahkan kursor ke candle untuk melihat OHLCV, EMA20, EMA50 &amp; RSI(14) eksak.</div>
          <div class="chart-box" id="chartBox"></div>
          <div class="chart-x" id="chartX"></div>
        </div>

        <div class="card">
          <div class="card-head">
            <h2 class="card-title">Live Screener Watchlist</h2>
            <div class="seg" id="wlTabs">
              <button data-wl="ALL" class="active">Semua</button>
              <button data-wl="IDX">IDX</button>
              <button data-wl="CRYPTO">Crypto</button>
            </div>
          </div>
          <div class="watchlist" id="watchlistEl">
            <div style="padding:20px;color:var(--muted);text-align:center;">Memindai saham IDX &amp; Crypto live...</div>
          </div>
        </div>
      </section>

      <!-- BOTTOM TABLE: BACKTEST LOG & SMC EVENTS -->
      <section class="card" id="bottomCard">
        <div class="card-head">
          <h2 class="card-title" id="tableTitle">Riwayat Trade Backtest (EMA Pullback + ATR RR 1:2)</h2>
          <div class="controls">
            <div class="seg" id="tableTabs">
              <button data-tab="trades" class="active">Backtest Trades</button>
              <button data-tab="smc">Event SMC (BOS/FVG)</button>
            </div>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead id="tableHead"></thead>
            <tbody id="tableBody"></tbody>
          </table>
        </div>
      </section>

      <div class="disclaimer">
        <strong>Catatan Edukasi &amp; Transparansi:</strong> QuantDesk ID adalah alat riset teknikal &amp; backtesting open-source memakai data pasar publik (Yahoo Finance &amp; Binance). Hasil backtest historis tidak menjamin kinerja masa depan dan bukan merupakan nasihat keuangan atau ajakan membeli/menjual aset tertentu.
      </div>
    </main>
  </div>
</div>

<!-- AI ANALYST PROMPT MODAL -->
<div class="modal-bg" id="promptModal">
  <div class="modal">
    <div class="modal-head">
      <h2>AI Market Analyst Prompt (Data Pasar Live)</h2>
      <button class="modal-close" id="closePromptBtn">×</button>
    </div>
    <div class="modal-body">
      <p style="font-size:13px;color:var(--muted);line-height:1.5;">
        Prompt di bawah sudah diisi otomatis dengan data OHLCV live, EMA20/50, RSI(14), ATR(14), zona FVG/Order Block, dan hasil backtest 1 tahun. Copy lalu tempel langsung ke Claude, Gemini, atau ChatGPT!
      </p>
      <pre class="prompt-pre" id="promptPre"></pre>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button class="btn-outline" id="closePromptBtn2">Tutup</button>
        <button class="btn-solid" id="copyPromptBtn">Copy Prompt Lengkap</button>
      </div>
    </div>
  </div>
</div>

<div class="toast" id="toast"></div>

<script>
const $ = (id) => document.getElementById(id);
let CUR_SYMBOL = 'BBCA.JK';
let CUR_RANGE = '6mo';
let CUR_WL_FILTER = 'ALL';
let CUR_TABLE_TAB = 'trades';
let CUR_DATA = null;
let WATCHLIST_DATA = [];
const OVERLAYS = { ema: true, fvg: true, ob: true, bos: true };

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.style.display = 'block';
  clearTimeout(window._tt);
  window._tt = setTimeout(() => { t.style.display = 'none'; }, 2800);
}
function esc(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function fmt(val, currency) {
  if (val == null || Number.isNaN(Number(val))) return '-';
  const n = Number(val);
  if (currency === 'IDR') return 'Rp ' + Math.round(n).toLocaleString('id-ID');
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function renderChart() {
  if (!CUR_DATA) return;
  const candles = CUR_DATA.candles;
  const visible = candles.slice(-90);
  const offset = candles.length - visible.length;
  const ema20 = CUR_DATA.series.ema20.slice(offset);
  const ema50 = CUR_DATA.series.ema50.slice(offset);
  const rsi14 = CUR_DATA.series.rsi14.slice(offset);
  const currency = CUR_DATA.summary.currency;

  const W = 760, H = 310, padL = 58, padR = 14, padT = 16, padB = 14;
  let minP = Infinity, maxP = -Infinity;
  for (const c of visible) {
    if (c.low < minP) minP = c.low;
    if (c.high > maxP) maxP = c.high;
  }
  const margin = (maxP - minP) * 0.08 || maxP * 0.02;
  minP -= margin; maxP += margin;
  const xStep = (W - padL - padR) / Math.max(1, visible.length);
  const xOf = (i) => padL + i * xStep + xStep * 0.5;
  const yOf = (p) => padT + ((maxP - p) / (maxP - minP)) * (H - padT - padB);

  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">';

  // Grid & Y-axis price labels
  for (let g = 0; g <= 4; g++) {
    const val = maxP - ((maxP - minP) * g) / 4;
    const y = yOf(val);
    svg += '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="#ECEEF2" stroke-width="1" stroke-dasharray="3 3"/>';
    const label = currency === 'IDR' ? Math.round(val).toLocaleString('id-ID') : val.toFixed(1);
    svg += '<text x="' + (padL - 8) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end" font-size="10.5" fill="#A1A1AA" font-family="Inter, sans-serif">' + label + '</text>';
  }

  // Fair Value Gaps (FVG) shaded zones
  if (OVERLAYS.fvg) {
    for (const f of CUR_DATA.smc.activeFvgs || []) {
      const localIdx = Math.max(0, f.index - offset);
      const x1 = xOf(localIdx);
      const y1 = yOf(f.top);
      const y2 = yOf(f.bottom);
      const fill = f.direction === 'BULLISH' ? 'rgba(16,185,129,0.14)' : 'rgba(239,68,68,0.13)';
      const stroke = f.direction === 'BULLISH' ? 'rgba(16,185,129,0.45)' : 'rgba(239,68,68,0.45)';
      svg += '<rect x="' + x1.toFixed(1) + '" y="' + Math.min(y1, y2).toFixed(1) + '" width="' + Math.max(10, W - padR - x1).toFixed(1) + '" height="' + Math.max(3, Math.abs(y2 - y1)).toFixed(1) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="0.8"/>';
    }
  }

  // Order Blocks (OB) subtle dashed boxes
  if (OVERLAYS.ob) {
    for (const ob of (CUR_DATA.smc.orderBlocks || []).slice(-3)) {
      const localIdx = ob.index - offset;
      if (localIdx < 0) continue;
      const x1 = xOf(localIdx);
      const y1 = yOf(ob.high);
      const y2 = yOf(ob.low);
      const col = ob.direction === 'BULLISH' ? '#7C3AED' : '#D97706';
      svg += '<rect x="' + x1.toFixed(1) + '" y="' + Math.min(y1, y2).toFixed(1) + '" width="' + Math.max(14, W - padR - x1).toFixed(1) + '" height="' + Math.max(3, Math.abs(y2 - y1)).toFixed(1) + '" fill="none" stroke="' + col + '" stroke-width="1" stroke-dasharray="4 3" opacity="0.65"/>';
    }
  }

  // Candles
  const bodyW = Math.max(2.6, Math.min(8, xStep * 0.62));
  visible.forEach((c, i) => {
    const x = xOf(i);
    const up = c.close >= c.open;
    const col = up ? '#10B981' : '#EF4444';
    const yH = yOf(c.high), yL = yOf(c.low);
    const yTop = yOf(Math.max(c.open, c.close));
    const yBot = yOf(Math.min(c.open, c.close));
    svg += '<line x1="' + x.toFixed(1) + '" y1="' + yH.toFixed(1) + '" x2="' + x.toFixed(1) + '" y2="' + yL.toFixed(1) + '" stroke="' + col + '" stroke-width="1.2"/>';
    svg += '<rect x="' + (x - bodyW / 2).toFixed(1) + '" y="' + yTop.toFixed(1) + '" width="' + bodyW.toFixed(1) + '" height="' + Math.max(1.5, yBot - yTop).toFixed(1) + '" fill="' + col + '" rx="1"/>';
  });

  // EMA 20 & EMA 50 smooth polylines
  if (OVERLAYS.ema) {
    const makePath = (arr, color) => {
      const pts = [];
      arr.forEach((v, i) => { if (v != null) pts.push(xOf(i).toFixed(1) + ',' + yOf(v).toFixed(1)); });
      return pts.length > 1 ? '<polyline fill="none" stroke="' + color + '" stroke-width="1.8" points="' + pts.join(' ') + '"/>' : '';
    };
    svg += makePath(ema20, '#7C3AED');
    svg += makePath(ema50, '#2563EB');
  }

  // BOS / CHoCH markers
  if (OVERLAYS.bos) {
    for (const ev of CUR_DATA.smc.structureEvents || []) {
      const localIdx = ev.index - offset;
      if (localIdx < 0 || localIdx >= visible.length) continue;
      const x = xOf(localIdx);
      const y = yOf(ev.level);
      const col = ev.direction === 'BULLISH' ? '#059669' : '#DC2626';
      svg += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3.4" fill="#FFFFFF" stroke="' + col + '" stroke-width="2"/>';
      svg += '<text x="' + x.toFixed(1) + '" y="' + (y - 7).toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + col + '">' + ev.event + '</text>';
    }
  }

  // Interactive hover hit strips
  visible.forEach((c, i) => {
    const x = padL + i * xStep;
    svg += '<rect class="c-hit" data-i="' + i + '" x="' + x.toFixed(1) + '" y="' + padT + '" width="' + xStep.toFixed(1) + '" height="' + (H - padT - padB) + '" fill="transparent"/>';
  });

  svg += '</svg>';
  $('chartBox').innerHTML = svg;

  // Date X-axis ticks (clean HTML so text never squishes)
  const ticks = [0, Math.floor(visible.length * 0.25), Math.floor(visible.length * 0.5), Math.floor(visible.length * 0.75), visible.length - 1];
  $('chartX').innerHTML = ticks.map(idx => '<span>' + (visible[idx]?.date || '') + '</span>').join('');

  const showCandleMeta = (i) => {
    const c = visible[i];
    if (!c) return;
    $('hoverOhlc').innerHTML =
      '<span>Tanggal: <b>' + c.date + '</b></span>' +
      '<span>O: <b>' + fmt(c.open, currency) + '</b></span>' +
      '<span>H: <b>' + fmt(c.high, currency) + '</b></span>' +
      '<span>L: <b>' + fmt(c.low, currency) + '</b></span>' +
      '<span>C: <b>' + fmt(c.close, currency) + '</b></span>' +
      '<span style="color:#7C3AED;">EMA20: <b>' + fmt(ema20[i], currency) + '</b></span>' +
      '<span style="color:#2563EB;">EMA50: <b>' + fmt(ema50[i], currency) + '</b></span>' +
      '<span>RSI14: <b>' + (rsi14[i] != null ? rsi14[i].toFixed(1) : '-') + '</b></span>';
  };
  showCandleMeta(visible.length - 1);
  $('chartBox').querySelectorAll('.c-hit').forEach(el => {
    el.addEventListener('mouseenter', () => showCandleMeta(Number(el.getAttribute('data-i'))));
  });
}

function renderTable() {
  if (!CUR_DATA) return;
  const cur = CUR_DATA.summary.currency;
  if (CUR_TABLE_TAB === 'trades') {
    $('tableTitle').textContent = 'Riwayat Trade Backtest (' + CUR_DATA.backtest.strategyName + ')';
    $('tableHead').innerHTML = '<tr><th>ID</th><th>Tanggal Entry</th><th>Harga Entry</th><th>Tanggal Exit</th><th>Harga Exit</th><th>Return Bersih</th><th>Status</th><th>Alasan Exit</th></tr>';
    const trades = CUR_DATA.backtest.trades || [];
    $('tableBody').innerHTML = trades.length
      ? trades.map(t => '<tr>' +
          '<td><strong>' + esc(t.id) + '</strong></td>' +
          '<td>' + esc(t.entryDate) + '</td>' +
          '<td>' + fmt(t.entryPrice, cur) + '</td>' +
          '<td>' + esc(t.exitDate) + '</td>' +
          '<td>' + fmt(t.exitPrice, cur) + '</td>' +
          '<td class="' + (t.returnPct >= 0 ? 'pos' : 'neg') + '">' + (t.returnPct >= 0 ? '+' : '') + t.returnPct + '%</td>' +
          '<td><span class="pill ' + (t.returnPct >= 0 ? 'pill-win' : 'pill-loss') + '">' + esc(t.outcome) + '</span></td>' +
          '<td>' + esc(t.reason) + '</td>' +
        '</tr>').join('')
      : '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:24px;">Belum ada setup pullback EMA20/50 yang memenuhi syarat pada rentang ini. Coba ganti rentang ke 1T (1 Tahun).</td></tr>';
  } else {
    $('tableTitle').textContent = 'Smart Money Concepts Events (BOS, CHoCH & Active FVG)';
    $('tableHead').innerHTML = '<tr><th>Tanggal</th><th>Tipe Event</th><th>Arah</th><th>Level Harga</th><th>Keterangan</th></tr>';
    const evs = (CUR_DATA.smc.structureEvents || []).slice().reverse().map(e => ({
      date: e.date, type: e.event, dir: e.direction, level: fmt(e.level, cur),
      note: 'Close ' + fmt(e.close, cur) + ' menembus struktur ' + e.direction.toLowerCase(),
    }));
    const fvgs = (CUR_DATA.smc.activeFvgs || []).slice().reverse().map(f => ({
      date: f.date, type: 'FVG (Aktif)', dir: f.direction,
      level: fmt(f.bottom, cur) + ' – ' + fmt(f.top, cur),
      note: 'Zona imbalance 3-candle belum termitigasi',
    }));
    const combined = [...fvgs, ...evs];
    $('tableBody').innerHTML = combined.length
      ? combined.map(r => '<tr>' +
          '<td>' + esc(r.date) + '</td>' +
          '<td><strong>' + esc(r.type) + '</strong></td>' +
          '<td><span class="pill ' + (r.dir === 'BULLISH' ? 'pill-win' : 'pill-loss') + '">' + esc(r.dir) + '</span></td>' +
          '<td>' + esc(r.level) + '</td>' +
          '<td>' + esc(r.note) + '</td>' +
        '</tr>').join('')
      : '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:24px;">Belum ada event SMC terdeteksi.</td></tr>';
  }
}

function renderWatchlist() {
  const list = CUR_WL_FILTER === 'ALL'
    ? WATCHLIST_DATA
    : WATCHLIST_DATA.filter(w => w.market === CUR_WL_FILTER);

  if (!list.length) {
    $('watchlistEl').innerHTML = '<div style="padding:20px;color:var(--muted);text-align:center;">Tidak ada data watchlist.</div>';
    return;
  }

  $('watchlistEl').innerHTML = list.map(item => {
    if (!item.ok) {
      return '<div class="wl-row"><div class="wl-left"><div class="wl-badge ' + esc(item.market) + '">' + esc(item.market) + '</div><div><div class="wl-sym">' + esc(item.symbol) + '</div><div class="wl-name">Error muat data</div></div></div></div>';
    }
    const active = item.symbol === CUR_SYMBOL ? ' active' : '';
    const chgCls = item.changePct >= 0 ? 'pos' : 'neg';
    const smcCls = item.smcTrend === 'BULLISH' ? 'pos' : (item.smcTrend === 'BEARISH' ? 'neg' : 'neu');
    return '<div class="wl-row' + active + '" data-sym="' + esc(item.symbol) + '">' +
      '<div class="wl-left">' +
        '<div class="wl-badge ' + esc(item.market) + '">' + esc(item.market) + '</div>' +
        '<div><div class="wl-sym">' + esc(item.symbol) + '</div><div class="wl-name">' + esc(item.name) + '</div></div>' +
      '</div>' +
      '<div class="wl-right">' +
        '<div class="wl-price">' + fmt(item.lastClose, item.currency) + '</div>' +
        '<div class="wl-sub"><span class="' + chgCls + '">' + (item.changePct >= 0 ? '+' : '') + item.changePct + '%</span><span class="' + smcCls + '">· ' + esc(item.smcTrend) + '</span></div>' +
      '</div>' +
    '</div>';
  }).join('');

  $('watchlistEl').querySelectorAll('[data-sym]').forEach(el => {
    el.addEventListener('click', () => loadSymbol(el.getAttribute('data-sym')));
  });
}

async function loadSymbol(symbol, forceRefresh = false) {
  CUR_SYMBOL = symbol.toUpperCase();
  $('heroTitle').textContent = CUR_SYMBOL + ' — Memuat data live...';
  try {
    const res = await fetch('/api/analyze?symbol=' + encodeURIComponent(CUR_SYMBOL) + '&range=' + encodeURIComponent(CUR_RANGE) + (forceRefresh ? '&refresh=1' : ''));
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal memuat ticker');
    CUR_DATA = data;
    const s = data.summary;
    const bt = data.backtest;

    $('heroTitle').textContent = s.symbol + ' — ' + s.name;
    $('heroPrice').textContent = fmt(s.lastClose, s.currency);
    $('heroChg').textContent = (s.changePct >= 0 ? '+' : '') + s.changePct + '%';
    $('heroChg').className = 'chg-pill ' + (s.changePct >= 0 ? 'chg-up' : 'chg-dn');
    $('heroMeta').textContent = s.source + ' · Update ' + s.lastDate + ' · ' + data.candles.length + ' candle harian';

    $('kpiScore').textContent = s.quantScore + '/100';
    $('kpiBias').textContent = s.bias + ' · SMC ' + s.smcTrend;
    $('kpiBias').className = s.bias === 'BULLISH' ? 'pos' : (s.bias === 'BEARISH' ? 'neg' : 'neu');
    $('kpiSmcMeta').textContent = (data.smc.activeFvgs?.length || 0) + ' FVG aktif · ' + (data.smc.structureEvents?.length || 0) + ' BOS/CHoCH';

    $('kpiBtReturn').textContent = (bt.netReturnPct >= 0 ? '+' : '') + bt.netReturnPct + '%';
    $('kpiBtReturn').style.color = bt.netReturnPct >= 0 ? '#059669' : '#DC2626';
    $('kpiBtWin').textContent = 'WinRate ' + bt.winRatePct + '% (' + bt.totalTrades + ' trade)';
    $('kpiBtDd').textContent = 'Max DD -' + bt.maxDrawdownPct + '% · PF ' + bt.profitFactor;

    $('kpiRsi').textContent = 'RSI ' + s.rsi14;
    $('kpiRiskLevels').textContent = 'SL ' + fmt(s.riskCalc.stopLoss, s.currency) + ' · TP ' + fmt(s.riskCalc.takeProfit, s.currency) + ' (RR 1:2)';

    $('promptPre').textContent = data.aiPrompt;

    renderChart();
    renderTable();
    renderWatchlist();
  } catch (err) {
    toast('Error: ' + err.message);
  }
}

async function loadWatchlist() {
  try {
    const res = await fetch('/api/screener?market=ALL&range=' + encodeURIComponent(CUR_RANGE));
    const json = await res.json();
    WATCHLIST_DATA = json.items || [];
    renderWatchlist();
  } catch (err) {
    toast('Screener error: ' + err.message);
  }
}

// Events
$('searchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const val = $('tickerInput').value.trim().toUpperCase();
  if (val) loadSymbol(val, true);
});
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    $('tickerInput').focus();
  }
});

$('rangeSeg').querySelectorAll('button').forEach(btn => {
  btn.addEventListener('click', () => {
    $('rangeSeg').querySelectorAll('button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    CUR_RANGE = btn.getAttribute('data-range');
    loadSymbol(CUR_SYMBOL);
  });
});

$('overlayToggles').querySelectorAll('button').forEach(btn => {
  btn.addEventListener('click', () => {
    const key = btn.getAttribute('data-ov');
    OVERLAYS[key] = !OVERLAYS[key];
    btn.classList.toggle('on', OVERLAYS[key]);
    renderChart();
  });
});

$('wlTabs').querySelectorAll('button').forEach(btn => {
  btn.addEventListener('click', () => {
    $('wlTabs').querySelectorAll('button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    CUR_WL_FILTER = btn.getAttribute('data-wl');
    renderWatchlist();
  });
});

$('sideNav').querySelectorAll('[data-market]').forEach(btn => {
  btn.addEventListener('click', () => {
    $('sideNav').querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    CUR_WL_FILTER = btn.getAttribute('data-market');
    renderWatchlist();
    if (CUR_WL_FILTER === 'CRYPTO') loadSymbol('BTCUSDT');
    else if (CUR_WL_FILTER === 'US') loadSymbol('NVDA');
    else if (CUR_WL_FILTER === 'IDX') loadSymbol('BBCA.JK');
  });
});

$('tableTabs').querySelectorAll('button').forEach(btn => {
  btn.addEventListener('click', () => {
    $('tableTabs').querySelectorAll('button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    CUR_TABLE_TAB = btn.getAttribute('data-tab');
    renderTable();
  });
});

$('navBacktest').addEventListener('click', () => {
  CUR_RANGE = '1y';
  $('rangeSeg').querySelectorAll('button').forEach(b => b.classList.toggle('active', b.getAttribute('data-range') === '1y'));
  loadSymbol(CUR_SYMBOL);
  $('bottomCard').scrollIntoView({ behavior: 'smooth' });
});

const openPrompt = () => $('promptModal').classList.add('open');
const closePrompt = () => $('promptModal').classList.remove('open');
$('btnOpenPrompt').addEventListener('click', openPrompt);
$('navPrompt').addEventListener('click', openPrompt);
$('closePromptBtn').addEventListener('click', closePrompt);
$('closePromptBtn2').addEventListener('click', closePrompt);
$('promptModal').addEventListener('click', (e) => { if (e.target === $('promptModal')) closePrompt(); });

$('copyPromptBtn').addEventListener('click', () => {
  navigator.clipboard.writeText($('promptPre').textContent || '').then(() => toast('AI Analyst Prompt disalin! Tempel ke Claude / Gemini.'));
});

$('sideScanBtn').addEventListener('click', async () => {
  toast('Memindai data live IDX & Crypto...');
  await Promise.all([loadWatchlist(), loadSymbol(CUR_SYMBOL, true)]);
  toast('Data live IDX & Crypto diperbarui!');
});

$('btnExportCsv').addEventListener('click', () => {
  if (!CUR_DATA) return;
  const rows = [['ID','EntryDate','EntryPrice','ExitDate','ExitPrice','ReturnPct','Outcome','Reason']];
  for (const t of CUR_DATA.backtest.trades || []) {
    rows.push([t.id, t.entryDate, t.entryPrice, t.exitDate, t.exitPrice, t.returnPct, t.outcome, t.reason]);
  }
  const csv = rows.map(r => r.map(v => '"' + String(v).replace(/"/g,'""') + '"').join(',')).join('\\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'quantdesk-backtest-' + CUR_SYMBOL + '.csv';
  a.click();
  toast('CSV backtest diunduh!');
});

loadSymbol('BBCA.JK');
loadWatchlist();
</script>
</body>
</html>`;

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const p = urlObj.pathname;

  if (req.method === 'GET' && p === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(INDEX_HTML);
    return;
  }

  if (req.method === 'GET' && p === '/api/analyze') {
    try {
      const symbol = normalizeSymbol(urlObj.searchParams.get('symbol') || 'BBCA.JK');
      const range = urlObj.searchParams.get('range') || '6mo';
      const refresh = urlObj.searchParams.get('refresh') === '1';
      const result = await analyzeSymbolFull(symbol, range, refresh);
      sendJson(res, 200, result);
    } catch (err) {
      sendJson(res, 400, { error: err.message });
    }
    return;
  }

  if (req.method === 'GET' && p === '/api/screener') {
    try {
      const market = (urlObj.searchParams.get('market') || 'ALL').toUpperCase();
      const range = urlObj.searchParams.get('range') || '6mo';
      const items = await scanWatchlist(market, range);
      sendJson(res, 200, { market, range, count: items.length, items });
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`QuantDesk ID berjalan di http://127.0.0.1:${PORT}`);
  console.log('Data live: Yahoo Finance (IDX .JK / US) & Binance Public API (Crypto) — Rp0 API Key');
});
