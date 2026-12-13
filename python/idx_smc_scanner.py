#!/usr/bin/env python3
"""
idx_smc_scanner.py — Zero-Dependency Python 3 Live IDX & Crypto SMC Scanner
Fetches live daily OHLCV candles from Yahoo Finance (IDX .JK / US) or Binance (Crypto),
computes EMA20, EMA50, RSI(14), ATR(14), Bullish/Bearish FVG, and prints an instant summary.

Usage:
    python python/idx_smc_scanner.py BBCA.JK BBRI.JK TLKM.JK BTCUSDT
"""

import json
import sys
import urllib.request


def fetch_yahoo(symbol: str, range_str: str = "6mo"):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?range={range_str}&interval=1d"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    res = data["chart"]["result"][0]
    q = res["indicators"]["quote"][0]
    candles = []
    for i, ts in enumerate(res.get("timestamp", [])):
        vals = (q["open"][i], q["high"][i], q["low"][i], q["close"][i])
        if any(v is None for v in vals):
            continue
        candles.append({"o": vals[0], "h": vals[1], "l": vals[2], "c": vals[3]})
    return candles


def fetch_binance(symbol: str, limit: int = 180):
    url = f"https://api.binance.com/api/v3/klines?symbol={symbol}&interval=1d&limit={limit}"
    req = urllib.request.Request(url, headers={"User-Agent": "QuantDesk-Py/1.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        rows = json.loads(resp.read().decode("utf-8"))
    return [{"o": float(r[1]), "h": float(r[2]), "l": float(r[3]), "c": float(r[4])} for r in rows]


def ema(values, period):
    k = 2 / (period + 1)
    val = sum(values[:period]) / period
    for v in values[period:]:
        val = v * k + val * (1 - k)
    return val


def rsi14(closes, period=14):
    gains, losses = [], []
    for i in range(1, period + 1):
        d = closes[i] - closes[i - 1]
        gains.append(max(d, 0.0))
        losses.append(max(-d, 0.0))
    ag, al = sum(gains) / period, sum(losses) / period
    for i in range(period + 1, len(closes)):
        d = closes[i] - closes[i - 1]
        ag = (ag * (period - 1) + max(d, 0.0)) / period
        al = (al * (period - 1) + max(-d, 0.0)) / period
    return 100.0 if al == 0 else 100.0 - (100.0 / (1.0 + ag / al))


def count_unmitigated_fvg(candles):
    bull, bear = 0, 0
    for i in range(2, len(candles)):
        if candles[i]["l"] > candles[i - 2]["h"]:
            if not any(c["l"] <= candles[i - 2]["h"] for c in candles[i + 1 :]):
                bull += 1
        elif candles[i]["h"] < candles[i - 2]["l"]:
            if not any(c["h"] >= candles[i - 2]["l"] for c in candles[i + 1 :]):
                bear += 1
    return bull, bear


def main():
    tickers = sys.argv[1:] or ["BBCA.JK", "BBRI.JK", "BMRI.JK", "TLKM.JK", "BTCUSDT", "ETHUSDT"]
    print(f"{'TICKER':<10} {'CLOSE':>12} {'EMA20':>11} {'EMA50':>11} {'RSI14':>7} {'TREND':<9} {'FVG(B/S)':>9}")
    print("-" * 74)
    for sym in tickers:
        try:
            candles = fetch_binance(sym) if sym.upper().endswith("USDT") else fetch_yahoo(sym)
            closes = [c["c"] for c in candles]
            e20, e50 = ema(closes, 20), ema(closes, 50)
            r = rsi14(closes)
            bull_fvg, bear_fvg = count_unmitigated_fvg(candles)
            trend = "BULLISH" if e20 > e50 and closes[-1] > e20 else ("BEARISH" if e20 < e50 else "NEUTRAL")
            print(f"{sym:<10} {closes[-1]:>12.2f} {e20:>11.2f} {e50:>11.2f} {r:>7.1f} {trend:<9} {bull_fvg:>3}/{bear_fvg:<3}")
        except Exception as exc:
            print(f"{sym:<10} ERROR: {exc}")


if __name__ == "__main__":
    main()
