/**
 * backtester.mjs — Transparent Walk-Forward Strategy Backtester (Zero Lookahead Bias)
 * Strategy: EMA20 > EMA50 Uptrend Pullback + RSI(14) Recovery + ATR Risk Management (1.5x SL / 3.0x TP)
 * Includes realistic 0.15% round-trip commission & slippage simulation.
 */

export function runBacktest(candles, series, { feePct = 0.0015, initialCapital = 10_000_000 } = {}) {
  const { ema20, ema50, rsi14, atr14 } = series;
  let equity = initialCapital;
  let peakEquity = initialCapital;
  let maxDrawdownPct = 0;

  let position = null;
  const trades = [];
  const equityCurve = [];

  for (let i = 52; i < candles.length - 1; i++) {
    const c = candles[i];
    const next = candles[i + 1];
    const e20 = ema20[i];
    const e50 = ema50[i];
    const r = rsi14[i];
    const rPrev = rsi14[i - 1];
    const atr = atr14[i];

    // Check open position exit on current candle high/low
    if (position) {
      let exitPrice = null;
      let exitReason = null;

      if (c.low <= position.stopLoss) {
        exitPrice = position.stopLoss;
        exitReason = 'Stop Loss (1.5x ATR)';
      } else if (c.high >= position.takeProfit) {
        exitPrice = position.takeProfit;
        exitReason = 'Take Profit (RR 1:2)';
      } else if (e20 && e50 && e20 < e50) {
        exitPrice = c.close;
        exitReason = 'Trend Exit (EMA Cross)';
      }

      if (exitPrice !== null) {
        const grossPct = (exitPrice - position.entryPrice) / position.entryPrice;
        const netPct = grossPct - feePct;
        const pnl = equity * netPct;
        equity += pnl;
        if (equity > peakEquity) peakEquity = equity;
        const dd = ((peakEquity - equity) / peakEquity) * 100;
        if (dd > maxDrawdownPct) maxDrawdownPct = dd;

        trades.push({
          id: `TRD-${String(trades.length + 1).padStart(2, '0')}`,
          entryDate: position.entryDate,
          entryIndex: position.entryIndex,
          entryPrice: Number(position.entryPrice.toFixed(2)),
          exitDate: c.date,
          exitIndex: i,
          exitPrice: Number(exitPrice.toFixed(2)),
          returnPct: Number((netPct * 100).toFixed(2)),
          outcome: netPct >= 0 ? 'WIN' : 'LOSS',
          reason: exitReason,
        });
        position = null;
      }
    }

    // Entry condition checked on close of candle i -> enters at open of candle i+1 (no lookahead!)
    if (!position && e20 && e50 && r && rPrev && atr) {
      const trendUp = e20 > e50 && c.close > e50;
      const pullbackReclaim = c.low <= e20 * 1.015 && c.close > e20 && r >= 45 && r <= 68 && r > rPrev;
      if (trendUp && pullbackReclaim) {
        const entryPrice = next.open;
        position = {
          entryDate: next.date,
          entryIndex: i + 1,
          entryPrice,
          stopLoss: entryPrice - atr * 1.5,
          takeProfit: entryPrice + atr * 3.0,
        };
      }
    }

    equityCurve.push({ date: c.date, equity: Math.round(equity) });
  }

  // Mark-to-market open position at final candle if still active
  if (position) {
    const last = candles[candles.length - 1];
    const netPct = (last.close - position.entryPrice) / position.entryPrice - feePct;
    equity += equity * netPct;
    trades.push({
      id: `TRD-${String(trades.length + 1).padStart(2, '0')}`,
      entryDate: position.entryDate,
      entryIndex: position.entryIndex,
      entryPrice: Number(position.entryPrice.toFixed(2)),
      exitDate: `${last.date} (Open)`,
      exitIndex: candles.length - 1,
      exitPrice: Number(last.close.toFixed(2)),
      returnPct: Number((netPct * 100).toFixed(2)),
      outcome: netPct >= 0 ? 'OPEN (+)' : 'OPEN (-)',
      reason: 'Posisi Aktif',
    });
  }

  const wins = trades.filter((t) => t.returnPct > 0);
  const losses = trades.filter((t) => t.returnPct <= 0);
  const grossWin = wins.reduce((s, t) => s + t.returnPct, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.returnPct, 0));
  const netReturnPct = ((equity - initialCapital) / initialCapital) * 100;

  return {
    strategyName: 'EMA20/50 Pullback + RSI Recovery + ATR (RR 1:2)',
    feeAssumptionPct: Number((feePct * 100).toFixed(2)),
    totalTrades: trades.length,
    winCount: wins.length,
    lossCount: losses.length,
    winRatePct: trades.length ? Number(((wins.length / trades.length) * 100).toFixed(1)) : 0,
    profitFactor: grossLoss > 0 ? Number((grossWin / grossLoss).toFixed(2)) : grossWin > 0 ? 9.99 : 0,
    netReturnPct: Number(netReturnPct.toFixed(2)),
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    trades: trades.reverse(),
    equityCurve,
  };
}

export function buildAiAnalystPrompt(analysis, backtest) {
  const s = analysis.summary;
  const latestBos = analysis.smc.structureEvents.slice(-3);
  const activeFvg = analysis.smc.activeFvgs.slice(-3);
  const latestOb = analysis.smc.orderBlocks.slice(-2);

  return `Kamu adalah Quantitative Market Analyst & Risk Manager objektif (bukan pom-pom saham dan tidak menjanjikan profit pasti).

DATA PASAR LIVE TERVERIFIKASI (${s.lastDate} · ${s.source}):
- Instrumen: ${s.symbol} (${s.name}) [${s.market} / ${s.currency}]
- Harga Terakhir: ${s.lastClose} (${s.changePct >= 0 ? '+' : ''}${s.changePct}%)
- EMA 20: ${s.ema20 ?? 'N/A'} | EMA 50: ${s.ema50 ?? 'N/A'} | SMA 200: ${s.sma200 ?? 'N/A'}
- RSI (14): ${s.rsi14} | ATR (14): ${s.atr14}
- Struktur Smart Money (SMC): ${s.smcTrend} | Quant Score: ${s.quantScore}/100 (${s.bias})
- Referensi Risk Sizing (ATR 1.5x / 3.0x): SL ${s.riskCalc.stopLoss.toFixed(2)} | TP ${s.riskCalc.takeProfit.toFixed(2)} (RR ${s.riskCalc.riskReward})

EVENT SMC TERBARU:
${latestBos.length ? latestBos.map((e) => `- ${e.date}: ${e.event} ${e.direction} di level ${e.level.toFixed(2)} (close ${e.close.toFixed(2)})`).join('\n') : '- Belum ada BOS/CHoCH signifikan baru.'}

FAIR VALUE GAP (FVG) BELUM TERMITIGASI:
${activeFvg.length ? activeFvg.map((f) => `- ${f.date}: ${f.direction} FVG zona ${f.bottom.toFixed(2)} - ${f.top.toFixed(2)}`).join('\n') : '- Tidak ada FVG aktif di dekat harga.'}

ORDER BLOCK TERDEKAT:
${latestOb.length ? latestOb.map((o) => `- ${o.date}: ${o.direction} OB zona ${o.low.toFixed(2)} - ${o.high.toFixed(2)}`).join('\n') : '- Tidak ada OB baru.'}

HASIL BACKTEST HISTORIS (${backtest.strategyName}):
- Total Trade: ${backtest.totalTrades} | Win Rate: ${backtest.winRatePct}% | Net Return: ${backtest.netReturnPct}% | Max Drawdown: -${backtest.maxDrawdownPct}% | Profit Factor: ${backtest.profitFactor}

TUGAS ANALISA:
1. Jelaskan kondisi struktur pasar ${s.symbol} saat ini dalam 3 poin objektif (tren, momentum RSI, dan lokasi zona SMC terdekat).
2. Buat 2 skenario seimbang: Skenario Bullish (konfirmasi apa yang wajib terjadi) dan Skenario Invalidation/Bearish (di harga berapa analisa batal).
3. Berikan rencana manajemen risiko konservatif (maks risiko 1% modal per transaksi) berdasarkan ATR ${s.atr14}.
4. Tutup dengan 1 catatan jujur risiko terbesar yang sering diabaikan trader ritel di aset ini.`;
}
