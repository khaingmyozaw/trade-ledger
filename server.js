const express = require("express");
const path = require("path");
const { readStore, writeStore, nextId, DATA_FILE } = require("./lib/store");
const { summarizeAll, roundMoney } = require("./lib/pnl");

const PORT = Number(process.env.PORT) || 3847;
const PRICE_CACHE_MS = 60_000;

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

let priceCache = { usd: null, fetchedAt: 0, source: null };

async function fetchBtcPriceUsd() {
  const now = Date.now();
  if (priceCache.usd != null && now - priceCache.fetchedAt < PRICE_CACHE_MS) {
    return priceCache;
  }

  try {
    const res = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd"
    );
    if (!res.ok) {
      throw new Error(`CoinGecko HTTP ${res.status}`);
    }
    const data = await res.json();
    const usd = Number(data?.bitcoin?.usd);
    if (!Number.isFinite(usd) || usd <= 0) {
      throw new Error("Invalid BTC price from CoinGecko");
    }
    priceCache = { usd, fetchedAt: now, error: null };
    return priceCache;
  } catch (err) {
    priceCache = {
      usd: priceCache.usd,
      fetchedAt: priceCache.fetchedAt,
      error: err.message || String(err),
    };
    return priceCache;
  }
}

function parsePositiveNumber(value, field) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) {
    const error = new Error(`${field} must be a positive number`);
    error.status = 400;
    throw error;
  }
  return n;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, dataFile: DATA_FILE });
});

app.get("/api/summary", async (_req, res) => {
  const price = await fetchBtcPriceUsd();
  const store = readStore();
  const summary = summarizeAll(store.trades, price.usd);
  res.json({
    currentBtcPrice: price.usd,
    priceFetchedAt: price.fetchedAt || null,
    priceError: price.error,
    dataFile: DATA_FILE,
    ...summary,
  });
});

app.post("/api/trades", async (req, res) => {
  try {
    const buyUsd = parsePositiveNumber(req.body.buyUsd, "buyUsd");
    const buyPrice = parsePositiveNumber(req.body.buyPrice, "buyPrice");
    const note = String(req.body.note || "").trim();
    const boughtAt = req.body.boughtAt
      ? String(req.body.boughtAt)
      : new Date().toISOString().slice(0, 10);

    const store = readStore();
    const trade = {
      id: nextId(store.trades),
      buyUsd: roundMoney(buyUsd),
      buyPrice,
      note,
      boughtAt,
      createdAt: new Date().toISOString(),
      sells: [],
    };
    store.trades.push(trade);
    writeStore(store);

    const price = await fetchBtcPriceUsd();
    const summary = summarizeAll(store.trades, price.usd);
    res.status(201).json({
      trade: summary.trades.find((t) => t.id === trade.id),
      currentBtcPrice: price.usd,
      priceError: price.error,
      totals: summary.totals,
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.post("/api/trades/:id/sells", async (req, res) => {
  try {
    const store = readStore();
    const trade = store.trades.find((t) => t.id === String(req.params.id));
    if (!trade) {
      return res.status(404).json({ error: "Trade not found" });
    }

    const sellUsd = parsePositiveNumber(req.body.sellUsd, "sellUsd");
    const sellPrice = parsePositiveNumber(req.body.sellPrice, "sellPrice");
    const note = String(req.body.note || "").trim();
    const soldAt = req.body.soldAt
      ? String(req.body.soldAt)
      : new Date().toISOString().slice(0, 10);

    const alreadySold = (trade.sells || []).reduce(
      (sum, s) => sum + Number(s.sellUsd || 0),
      0
    );
    const remaining = Number(trade.buyUsd) - alreadySold;
    if (sellUsd > remaining + 0.0001) {
      return res.status(400).json({
        error: `Sell amount exceeds remaining purchase dollars ($${remaining.toFixed(2)} left)`,
        remainingUsd: roundMoney(remaining),
      });
    }

    const sell = {
      id: nextId(trade.sells || []),
      sellUsd: roundMoney(Math.min(sellUsd, remaining)),
      sellPrice,
      note,
      soldAt,
      createdAt: new Date().toISOString(),
    };
    trade.sells = trade.sells || [];
    trade.sells.push(sell);
    writeStore(store);

    const price = await fetchBtcPriceUsd();
    const summary = summarizeAll(store.trades, price.usd);
    res.status(201).json({
      trade: summary.trades.find((t) => t.id === trade.id),
      currentBtcPrice: price.usd,
      priceError: price.error,
      totals: summary.totals,
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.delete("/api/trades/:id", async (req, res) => {
  const store = readStore();
  const before = store.trades.length;
  store.trades = store.trades.filter((t) => t.id !== String(req.params.id));
  if (store.trades.length === before) {
    return res.status(404).json({ error: "Trade not found" });
  }
  writeStore(store);
  const price = await fetchBtcPriceUsd();
  const summary = summarizeAll(store.trades, price.usd);
  res.json({ ok: true, totals: summary.totals, trades: summary.trades });
});

app.listen(PORT, () => {
  console.log(`Bitcoin trade ledger running at http://localhost:${PORT}`);
  console.log(`Data file: ${DATA_FILE}`);
});
