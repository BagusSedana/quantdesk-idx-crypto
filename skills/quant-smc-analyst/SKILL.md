---
name: quant-smc-analyst
description: Menganalisa saham Indonesia (IDX .JK), Crypto, atau saham US secara objektif menggunakan data OHLCV live, Smart Money Concepts (BOS/CHoCH, FVG, Order Block), RSI/EMA, backtest 1 tahun, dan manajemen risiko berbasis ATR (maks risiko 1% modal) — tanpa pom-pom atau janji profit pasti.
---

# QuantDesk ID — Smart Money & Risk Analyst Skill

## Kapan Skill Ini Dipakai
Aktifkan saat user meminta:
- "analisa saham BBCA / BBRI / TLKM pakai Smart Money Concepts"
- "scan crypto BTCUSDT / ETHUSDT + cek FVG & Order Block"
- "buat rencana risk management berdasarkan ATR & backtest 1 tahun"

## Aturan Wajib (Hard Constraints)
1. **Wajib Data Nyata (No Hallucinated Prices):** Selalu jalankan `node src/cli/scanner.mjs --ticker <SYMBOL> --range 1y` atau baca output QuantDesk terlebih dahulu — DILARANG mengarang harga saham/crypto dari ingatan!
2. **Objektif 2 Arah:** Setiap analisa WAJIB menyajikan Skenario Bullish (syarat konfirmasi) DAN Skenario Invalidation/Bearish (level batal).
3. **Wajib Risk Management:** Selalu hitung jarak Stop Loss berdasarkan `1.5 × ATR(14)` dan batas risiko konservatif maksimal `1%` dari modal per posisi.
4. **Nol Pom-Pom / Nol Janji Cuan:** Dilarang keras mengatakan *"pasti naik"*, *"cuan terjamin"*, atau *"all-in"*. Selalu sertakan catatan bahwa ini riset teknikal & edukasi kuantitatif.

## Alur Kerja 3 Langkah
1. Jalankan scanner live: `node src/cli/scanner.mjs --ticker <SYMBOL> --range 1y --export-prompt`.
2. Evaluasi 4 pilar dari data live: Tren (`EMA20/EMA50`), Momentum (`RSI14`), Struktur SMC (`BOS/CHoCH`, `FVG` aktif, `Order Block`), dan Kinerja Backtest 1 Tahun (`WinRate`, `Max Drawdown`, `Profit Factor`).
3. Keluarkan ringkasan terstruktur: Kondisi Saat Ini → Skenario Bullish vs Invalidation → Kalkulasi Position Sizing 1% Risk → 1 Risiko Terbesar Aset Ini.
