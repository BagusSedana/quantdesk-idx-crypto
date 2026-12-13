/**
 * smc-indicators.mjs — Real Technical & Smart Money Concepts (SMC) Engine
 * Computes EMA20, EMA50, SMA200, RSI(14), ATR(14), Swing High/Low,
 * Market Structure (BOS / CHoCH), Fair Value Gaps (FVG), and Order Blocks (OB).
 */

export function calcEMA(values, period) {
  const out = new Array(values.length).fill(null);
  if (values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let prev = sum / period;
  out[period - 1] = prev;
  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

export function calcSMA(values, period) {
  const out = new Array(values.length).fill(null);
  if (values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

export function calcRSI(closes, period = 14) {
  const out = new Array(closes.length).fill(null);
  if (closes.length <= period) return out;
  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum -= diff;
  }
  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function calcATR(candles, period = 14) {
  const out = new Array(candles.length).fill(null);
  if (candles.length <= period) return out;
  const tr = candles.map((c, i) => {
    if (i === 0) return c.high - c.low;
    const prevClose = candles[i - 1].close;
    return Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose));
  });
  let sum = 0;
  for (let i = 1; i <= period; i++) sum += tr[i];
  let atr = sum / period;
  out[period] = atr;
  for (let i = period + 1; i < candles.length; i++) {
    atr = (atr * (period - 1) + tr[i]) / period;
    out[i] = atr;
  }
  return out;
}

export function detectSmartMoney(candles, atrSeries, lookback = 3) {
  const swings = [];
  for (let i = lookback; i < candles.length - lookback; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = i - lookback; j <= i + lookback; j++) {
      if (j === i) continue;
      if (candles[j].high >= candles[i].high) isHigh = false;
      if (candles[j].low <= candles[i].low) isLow = false;
    }
    if (isHigh) swings.push({ index: i, date: candles[i].date, type: 'SH', price: candles[i].high });
    if (isLow) swings.push({ index: i, date: candles[i].date, type: 'SL', price: candles[i].low });
  }

  // Market Structure Events: BOS (Break of Structure) & CHoCH (Change of Character)
  const structureEvents = [];
  let lastSH = null;
  let lastSL = null;
  let trend = 'NEUTRAL';

  let sPtr = 0;
  for (let i = 0; i < candles.length; i++) {
    while (sPtr < swings.length && swings[sPtr].index + lookback <= i) {
      if (swings[sPtr].type === 'SH') lastSH = swings[sPtr];
      if (swings[sPtr].type === 'SL') lastSL = swings[sPtr];
      sPtr++;
    }
    const c = candles[i];
    if (lastSH && c.close > lastSH.price) {
      const eventType = trend === 'BEARISH' ? 'CHoCH' : 'BOS';
      structureEvents.push({
        index: i,
        date: c.date,
        event: eventType,
        direction: 'BULLISH',
        level: lastSH.price,
        close: c.close,
      });
      trend = 'BULLISH';
      lastSH = null;
    } else if (lastSL && c.close < lastSL.price) {
      const eventType = trend === 'BULLISH' ? 'CHoCH' : 'BOS';
      structureEvents.push({
        index: i,
        date: c.date,
        event: eventType,
        direction: 'BEARISH',
        level: lastSL.price,
        close: c.close,
      });
      trend = 'BEARISH';
      lastSL = null;
    }
  }

  // Fair Value Gaps (FVG) — 3-candle price imbalance + mitigation check
  const fvgs = [];
  for (let i = 2; i < candles.length; i++) {
    const prev2 = candles[i - 2];
    const curr = candles[i];
    const atr = atrSeries[i] || (curr.high - curr.low);
    const minGap = atr * 0.25;

    if (curr.low > prev2.high && curr.low - prev2.high >= minGap) {
      let mitigated = false;
      for (let k = i + 1; k < candles.length; k++) {
        if (candles[k].low <= prev2.high) {
          mitigated = true;
          break;
        }
      }
      fvgs.push({
        index: i,
        date: curr.date,
        direction: 'BULLISH',
        bottom: prev2.high,
        top: curr.low,
        mitigated,
      });
    } else if (curr.high < prev2.low && prev2.low - curr.high >= minGap) {
      let mitigated = false;
      for (let k = i + 1; k < candles.length; k++) {
        if (candles[k].high >= prev2.low) {
          mitigated = true;
          break;
        }
      }
      fvgs.push({
        index: i,
        date: curr.date,
        direction: 'BEARISH',
        bottom: curr.high,
        top: prev2.low,
        mitigated,
      });
    }
  }

  // Order Blocks (OB) — Last opposing candle right before an impulse move >= 1.35 * ATR
  const orderBlocks = [];
  for (let i = 1; i < candles.length; i++) {
    const prev = candles[i - 1];
    const curr = candles[i];
    const atr = atrSeries[i] || 0;
    if (!atr) continue;
    const body = Math.abs(curr.close - curr.open);
    if (body < atr * 1.35) continue;

    if (curr.close > curr.open && prev.close < prev.open) {
      orderBlocks.push({
        index: i - 1,
        date: prev.date,
        direction: 'BULLISH',
        low: prev.low,
        high: prev.high,
      });
    } else if (curr.close < curr.open && prev.close > prev.open) {
      orderBlocks.push({
        index: i - 1,
        date: prev.date,
        direction: 'BEARISH',
        low: prev.low,
        high: prev.high,
      });
    }
  }

  return {
    trend,
    swings: swings.slice(-24),
    structureEvents: structureEvents.slice(-16),
    fvgs: fvgs.slice(-14),
    activeFvgs: fvgs.filter((f) => !f.mitigated).slice(-6),
    orderBlocks: orderBlocks.slice(-8),
  };
}

export function analyzeMarket(marketData) {
  const candles = marketData.candles;
  const closes = candles.map((c) => c.close);
  const ema20 = calcEMA(closes, 20);
  const ema50 = calcEMA(closes, 50);
  const sma200 = calcSMA(closes, 200);
  const rsi14 = calcRSI(closes, 14);
  const atr14 = calcATR(candles, 14);
  const smc = detectSmartMoney(candles, atr14, 3);

  const lastIdx = candles.length - 1;
  const last = candles[lastIdx];
  const prev = candles[lastIdx - 1] || last;
  const changePct = prev.close ? ((last.close - prev.close) / prev.close) * 100 : 0;

  const curEma20 = ema20[lastIdx];
  const curEma50 = ema50[lastIdx];
  const curSma200 = sma200[lastIdx];
  const curRsi = rsi14[lastIdx] ?? 50;
  const curAtr = atr14[lastIdx] ?? (last.high - last.low);

  // Quantitative composite research score (0-100, transparent breakdown)
  let score = 50;
  const reasons = [];

  if (curEma20 && curEma50) {
    if (curEma20 > curEma50) {
      score += 15;
      reasons.push('EMA20 di atas EMA50 (momentum tren naik)');
    } else {
      score -= 15;
      reasons.push('EMA20 di bawah EMA50 (tekanan tren turun)');
    }
  }
  if (curEma20 && last.close > curEma20) {
    score += 10;
    reasons.push('Harga bertahan di atas EMA20');
  } else if (curEma20) {
    score -= 10;
    reasons.push('Harga berada di bawah EMA20');
  }
  if (smc.trend === 'BULLISH') {
    score += 15;
    reasons.push('Struktur SMC Bullish (BOS/CHoCH naik terakhir)');
  } else if (smc.trend === 'BEARISH') {
    score -= 15;
    reasons.push('Struktur SMC Bearish (BOS/CHoCH turun terakhir)');
  }

  if (curRsi >= 42 && curRsi <= 65) {
    score += 10;
    reasons.push(`RSI(14) di zona sehat (${curRsi.toFixed(1)})`);
  } else if (curRsi < 32) {
    score += 5;
    reasons.push(`RSI(14) oversold (${curRsi.toFixed(1)}) — pantau konfirmasi CHoCH`);
  } else if (curRsi > 72) {
    score -= 10;
    reasons.push(`RSI(14) overbought (${curRsi.toFixed(1)}) — rawan pullback`);
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const bias = score >= 65 ? 'BULLISH' : score <= 38 ? 'BEARISH' : 'NEUTRAL';

  // ATR-based educational Risk Management reference (1.5x ATR SL, 3.0x ATR TP = RR 1:2)
  const riskCalc = {
    entryRef: last.close,
    atr: curAtr,
    stopLoss: bias === 'BEARISH' ? last.close + curAtr * 1.5 : Math.max(0, last.close - curAtr * 1.5),
    takeProfit: bias === 'BEARISH' ? Math.max(0, last.close - curAtr * 3.0) : last.close + curAtr * 3.0,
    riskReward: '1 : 2.0',
  };

  return {
    summary: {
      symbol: marketData.symbol,
      name: marketData.name,
      market: marketData.market,
      currency: marketData.currency,
      source: marketData.source,
      lastDate: last.date,
      lastClose: last.close,
      changePct: Number(changePct.toFixed(2)),
      ema20: curEma20 ? Number(curEma20.toFixed(2)) : null,
      ema50: curEma50 ? Number(curEma50.toFixed(2)) : null,
      sma200: curSma200 ? Number(curSma200.toFixed(2)) : null,
      rsi14: Number(curRsi.toFixed(1)),
      atr14: Number(curAtr.toFixed(2)),
      smcTrend: smc.trend,
      quantScore: score,
      bias,
      reasons,
      riskCalc,
    },
    series: { ema20, ema50, sma200, rsi14, atr14 },
    smc,
  };
}
