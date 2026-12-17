/**
 * Trade model (dollar-based):
 * - buyUsd: how many dollars were spent to buy Bitcoin
 * - buyPrice: BTC/USD price at purchase
 * - sells[]: each sell has sellUsd (dollars of the *original purchase* being closed)
 *   and sellPrice (BTC/USD at sale)
 *
 * Example: buy $30, then sell $10 of that purchase → sellUsd = 10
 * (not “$10 of current market value”).
 */

function roundMoney(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function roundBtc(n) {
  return Math.round((Number(n) + Number.EPSILON) * 1e8) / 1e8;
}

function summarizeTrade(trade, currentBtcPrice) {
  const buyUsd = Number(trade.buyUsd);
  const buyPrice = Number(trade.buyPrice);
  const sells = Array.isArray(trade.sells) ? trade.sells : [];

  const btcBought = buyPrice > 0 ? buyUsd / buyPrice : 0;
  const soldUsd = sells.reduce((sum, s) => sum + Number(s.sellUsd || 0), 0);
  const remainingUsd = Math.max(0, buyUsd - soldUsd);
  const remainingBtc = buyPrice > 0 ? remainingUsd / buyPrice : 0;

  let realizedPnL = 0;
  const sellDetails = sells.map((s) => {
    const sellUsd = Number(s.sellUsd);
    const sellPrice = Number(s.sellPrice);
    const btcSold = buyPrice > 0 ? sellUsd / buyPrice : 0;
    const proceeds = btcSold * sellPrice;
    const pnl = proceeds - sellUsd;
    realizedPnL += pnl;
    return {
      id: s.id,
      sellUsd: roundMoney(sellUsd),
      sellPrice: Number(sellPrice),
      soldAt: s.soldAt,
      note: s.note || "",
      btcSold: roundBtc(btcSold),
      proceeds: roundMoney(proceeds),
      pnl: roundMoney(pnl),
    };
  });

  const openValue =
    currentBtcPrice != null && Number.isFinite(currentBtcPrice)
      ? remainingBtc * Number(currentBtcPrice)
      : null;
  const unrealizedPnL =
    openValue == null ? null : openValue - remainingUsd;
  const totalPnL =
    unrealizedPnL == null ? realizedPnL : realizedPnL + unrealizedPnL;

  const status =
    remainingUsd <= 0.0001
      ? "closed"
      : soldUsd > 0
        ? "partial"
        : "open";

  return {
    id: trade.id,
    note: trade.note || "",
    boughtAt: trade.boughtAt,
    createdAt: trade.createdAt,
    buyUsd: roundMoney(buyUsd),
    buyPrice: Number(buyPrice),
    btcBought: roundBtc(btcBought),
    soldUsd: roundMoney(soldUsd),
    remainingUsd: roundMoney(remainingUsd),
    remainingBtc: roundBtc(remainingBtc),
    openValue: openValue == null ? null : roundMoney(openValue),
    realizedPnL: roundMoney(realizedPnL),
    unrealizedPnL: unrealizedPnL == null ? null : roundMoney(unrealizedPnL),
    totalPnL: roundMoney(totalPnL),
    status,
    sells: sellDetails,
  };
}

function summarizeAll(trades, currentBtcPrice) {
  const items = trades.map((t) => summarizeTrade(t, currentBtcPrice));
  const totals = items.reduce(
    (acc, t) => {
      acc.buyUsd += t.buyUsd;
      acc.soldUsd += t.soldUsd;
      acc.remainingUsd += t.remainingUsd;
      acc.realizedPnL += t.realizedPnL;
      if (t.openValue != null) acc.openValue += t.openValue;
      if (t.unrealizedPnL != null) acc.unrealizedPnL += t.unrealizedPnL;
      acc.totalPnL += t.totalPnL;
      return acc;
    },
    {
      buyUsd: 0,
      soldUsd: 0,
      remainingUsd: 0,
      openValue: 0,
      realizedPnL: 0,
      unrealizedPnL: 0,
      totalPnL: 0,
    }
  );

  return {
    trades: items,
    totals: {
      buyUsd: roundMoney(totals.buyUsd),
      soldUsd: roundMoney(totals.soldUsd),
      remainingUsd: roundMoney(totals.remainingUsd),
      openValue: roundMoney(totals.openValue),
      realizedPnL: roundMoney(totals.realizedPnL),
      unrealizedPnL: roundMoney(totals.unrealizedPnL),
      totalPnL: roundMoney(totals.totalPnL),
    },
  };
}

module.exports = {
  summarizeTrade,
  summarizeAll,
  roundMoney,
};
