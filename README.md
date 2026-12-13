# QuantDesk ID — Live IDX Stocks & Crypto SMC Screener + Backtester (MIT)

![QuantDesk ID Cover](assets/00-cover-quantdesk-id.jpg)

Terminal riset kuantitatif & Smart Money Concepts (SMC) **100% open-source, zero `npm install`, zero API key berbayar** untuk saham Indonesia (**IDX `.JK`**), **Crypto live**, dan saham **US** — dibuat oleh **Bagus Sedana (`@bgsedana`)**.

![Live QuantDesk ID Light SaaS Terminal](assets/proof-01-quantdesk-terminal.jpg)
![Live CLI Output Windows Node + Python](assets/03-live-cli-proof-windows.jpg)

---

## Fitur Nyata (Sudah Diuji Live di Windows 11)

- **Data Pasar Live Rp0:** Yahoo Finance Chart API untuk saham Indonesia (`BBCA.JK`, `BBRI.JK`, `BMRI.JK`, `TLKM.JK`, `ASII.JK`, `BBNI.JK`, `ANTM.JK`, `ICBP.JK`, dll.) & saham US (`NVDA`, `AAPL`), serta Binance Public API untuk Crypto (`BTCUSDT`, `ETHUSDT`, `SOLUSDT`, `BNBUSDT`).
- **Mesin Indikator & Smart Money Concepts (SMC):**
  - `EMA 20`, `EMA 50`, `SMA 200`, `RSI (14)`, `ATR (14)`
  - Deteksi otomatis **Swing High/Low (anti-repaint)**, **BOS (Break of Structure)**, **CHoCH (Change of Character)**, **Fair Value Gaps (FVG)** aktif, dan **Order Blocks (OB)**.
- **Backtester Walk-Forward Anti-Lookahead:** Entry di *Open* candle berikutnya (`i+1`), potongan fee realistis `0.15%`, SL dinamis `1.5× ATR` & TP `3.0× ATR` (`RR 1:2`), plus **Export CSV** untuk audit Excel.
- **Clean Light SaaS Web Terminal (`http://127.0.0.1:4820`):** Candlestick SVG interaktif dengan hover crosshair OHLCV, toggle overlay `EMA` / `FVG` / `Order Block` / `BOS-CHoCH`, watchlist live, dan **1-klik Copy AI Analyst Prompt**.
- **Python 3 Companion (`python/idx_smc_scanner.py`):** Jalan murni dengan library bawaan Python (zero `pip install` error!).
- **Agent Skill (`skills/quant-smc-analyst/SKILL.md`):** Siap dipasang di Claude Code, Antigravity, dan Gemini CLI.

---

## Quick Start (1 Menit)

```bash
git clone https://github.com/BagusSedana/quantdesk-idx-crypto.git
cd quantdesk-idx-crypto

# 1. Jalankan Web Terminal Light SaaS di http://127.0.0.1:4820
node src/server.mjs

# 2. Scan 8 Saham Blue-Chip IDX + Backtest 1 Tahun lewat CLI
node src/cli/scanner.mjs --market IDX --range 1y

# 3. Scan 1 Saham & Export AI Analyst Prompt siap tempel ke Claude/Gemini
node src/cli/scanner.mjs --ticker BBCA.JK --range 1y --export-prompt

# 4. Versi Python 3 (tanpa pip install!)
python python/idx_smc_scanner.py BBCA.JK BBRI.JK BMRI.JK TLKM.JK BTCUSDT ETHUSDT
```

---

## Disclaimer Edukasi
Seluruh kode, indikator, hasil backtest historis, dan prompt analisa AI di repository ini bersifat **edukasi dan alat riset kuantitatif semata** — **bukan** nasihat keuangan, bukan rekomendasi beli/jual, dan hasil masa lalu tidak menjamin kinerja masa depan.

Dibuat oleh **[Bagus Sedana](https://bagussedana.github.io/)** · Kelas lengkap di **[Classai.id (@bgsedana)](https://classai.id/@bgsedana)**
