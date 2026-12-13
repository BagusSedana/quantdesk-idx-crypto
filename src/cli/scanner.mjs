#!/usr/bin/env node
/**
 * scanner.mjs — Live IDX & Crypto Smart Money Concepts (SMC) CLI Screener
 * Zero dependencies, zero API key required.
 *
 * Examples:
 *   node src/cli/scanner.mjs --market IDX
 *   node src/cli/scanner.mjs --market CRYPTO
 *   node src/cli/scanner.mjs --ticker BBCA.JK --range 1y --export-prompt
 */

import fs from 'node:fs';
import path from 'node:path';
import { WATCHLIST, fetchMarketData } from '../lib/market-data.mjs';
import { analyzeMarket } from '../lib/smc-indicators.mjs';
import { runBacktest, buildAiAnalystPrompt } from '../lib/backtester.mjs';

function parseArgs(argv) {
  const args = { market: 'ALL', ticker: null, range: '1y', exportPrompt: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--market' && argv[i + 1]) args.market = argv[++i].toUpperCase();
    else if (a === '--ticker' && argv[i + 1]) args.ticker = argv[++i].toUpperCase();
    else if (a === '--range' && argv[i + 1]) args.range = argv[++i];
    else if (a === '--export-prompt') args.exportPrompt = true;
  }
  return args;
}

function fmtPrice(val, currency) {
  if (currency === 'IDR') return `Rp ${Math.round(val).toLocaleString('id-ID')}`;
  return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

async function main() {
  const cli = parseArgs(process.argv.slice(2));
  console.log('=========================================================================');
  console.log('  QUANTDESK ID — LIVE IDX & CRYPTO SMC SCREENER + BACKTESTER (RP0)');
  console.log('=========================================================================');

  if (cli.ticker) {
    const data = await fetchMarketData(cli.ticker, cli.range, { forceRefresh: true });
    const analysis = analyzeMarket(data);
    const bt = runBacktest(data.candles, analysis.series);
    const s = analysis.summary;

    console.log(`Ticker      : ${s.symbol} (${s.name}) [${s.market}]`);
    console.log(`Source      : ${s.source}`);
    console.log(`Last Price  : ${fmtPrice(s.lastClose, s.currency)} (${s.changePct >= 0 ? '+' : ''}${s.changePct}%) on ${s.lastDate}`);
    console.log(`EMA20/EMA50 : ${s.ema20 ?? '-'} / ${s.ema50 ?? '-'} | RSI(14): ${s.rsi14} | ATR(14): ${s.atr14}`);
    console.log(`SMC Trend   : ${s.smcTrend} | Quant Score: ${s.quantScore}/100 (${s.bias})`);
    console.log(`Active FVGs : ${analysis.smc.activeFvgs.length} | Recent BOS/CHoCH: ${analysis.smc.structureEvents.length}`);
    console.log(`Backtest 1Y : Net ${bt.netReturnPct}% | WinRate ${bt.winRatePct}% (${bt.winCount}W/${bt.lossCount}L) | MaxDD -${bt.maxDrawdownPct}% | PF ${bt.profitFactor}`);
    console.log('-------------------------------------------------------------------------');

    if (cli.exportPrompt) {
      const outDir = path.resolve(process.cwd(), 'output');
      fs.mkdirSync(outDir, { recursive: true });
      const outPath = path.join(outDir, `ai-prompt-${s.symbol.replace(/[^A-Z0-9]/g, '_')}.md`);
      fs.writeFileSync(outPath, buildAiAnalystPrompt(analysis, bt), 'utf8');
      console.log('AI Analyst Prompt exported to:', outPath);
    }
    return;
  }

  const targets = cli.market === 'ALL'
    ? WATCHLIST
    : WATCHLIST.filter((w) => w.market === cli.market);

  const rows = [];
  for (const item of targets) {
    try {
      const data = await fetchMarketData(item.symbol, cli.range);
      const analysis = analyzeMarket(data);
      const bt = runBacktest(data.candles, analysis.series);
      const s = analysis.summary;
      rows.push({
        Ticker: s.symbol,
        Market: s.market,
        Price: fmtPrice(s.lastClose, s.currency),
        'Chg%': `${s.changePct >= 0 ? '+' : ''}${s.changePct}%`,
        RSI14: s.rsi14,
        SMC: s.smcTrend,
        Score: `${s.quantScore}/100`,
        'BT_1Y': `${bt.netReturnPct >= 0 ? '+' : ''}${bt.netReturnPct}%`,
        WinRate: `${bt.winRatePct}%`,
      });
    } catch (err) {
      rows.push({ Ticker: item.symbol, Market: item.market, Price: 'ERR', 'Chg%': err.message.slice(0, 20) });
    }
  }

  console.table(rows);
  console.log('Disclaimer: Alat riset teknikal & edukasi kuantitatif — bukan ajakan beli/jual.');
}

main().catch((e) => {
  console.error('SCANNER ERROR:', e.message);
  process.exit(1);
});
