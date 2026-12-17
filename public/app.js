const money = (n) => {
  if (n == null || Number.isNaN(Number(n))) return "—";
  const value = Number(n);
  const sign = value > 0 ? "+" : "";
  return `${sign}$${value.toFixed(2)}`;
};

const plainMoney = (n) => {
  if (n == null || Number.isNaN(Number(n))) return "—";
  return `$${Number(n).toFixed(2)}`;
};

const pnlClass = (n) => {
  if (n == null || Math.abs(Number(n)) < 0.005) return "";
  return Number(n) >= 0 ? "gain" : "loss";
};

const statusLabel = {
  open: "ဖွင့်ထား",
  partial: "တစ်စိတ်ရောင်းပြီး",
  closed: "ပိတ်ပြီး",
};

const els = {
  btcPrice: document.getElementById("btc-price"),
  priceMeta: document.getElementById("price-meta"),
  totalPnl: document.getElementById("total-pnl"),
  realizedPnl: document.getElementById("realized-pnl"),
  unrealizedPnl: document.getElementById("unrealized-pnl"),
  remainingUsd: document.getElementById("remaining-usd"),
  trades: document.getElementById("trades"),
  empty: document.getElementById("empty-state"),
  status: document.getElementById("status-msg"),
  buyForm: document.getElementById("buy-form"),
  sellDialog: document.getElementById("sell-dialog"),
  sellForm: document.getElementById("sell-form"),
  sellContext: document.getElementById("sell-context"),
  refreshBtn: document.getElementById("refresh-btn"),
};

function setStatus(message, isError = false) {
  els.status.textContent = message || "";
  els.status.classList.toggle("error", Boolean(isError));
}

function applyTotals(totals) {
  els.totalPnl.textContent = money(totals.totalPnL);
  els.totalPnl.className = `value ${pnlClass(totals.totalPnL)}`;
  els.realizedPnl.textContent = money(totals.realizedPnL);
  els.realizedPnl.className = `value ${pnlClass(totals.realizedPnL)}`;
  els.unrealizedPnl.textContent = money(totals.unrealizedPnL);
  els.unrealizedPnl.className = `value ${pnlClass(totals.unrealizedPnL)}`;
  els.remainingUsd.textContent = plainMoney(totals.remainingUsd);
}

function renderTrades(trades) {
  els.trades.innerHTML = "";
  els.empty.hidden = trades.length > 0;

  for (const trade of trades) {
    const card = document.createElement("article");
    card.className = "trade";
    card.dataset.id = trade.id;

    const sellsHtml =
      trade.sells.length === 0
        ? ""
        : `<ul class="sells">${trade.sells
            .map(
              (s) =>
                `<li>${s.soldAt || "—"} · မူလဝယ်ငွေမှ ${plainMoney(s.sellUsd)} · ရောင်းဈေး $${Number(
                  s.sellPrice
                ).toLocaleString()} · P&amp;L <span class="${pnlClass(s.pnl)}">${money(s.pnl)}</span>${
                  s.note ? ` · ${escapeHtml(s.note)}` : ""
                }</li>`
            )
            .join("")}</ul>`;

    card.innerHTML = `
      <div class="trade-top">
        <div>
          <p class="trade-title">
            မှတ်တမ်း #${escapeHtml(trade.id)}
            <span class="badge ${trade.status}">${statusLabel[trade.status] || trade.status}</span>
          </p>
          <p class="meta">
            ဝယ်ရက် ${escapeHtml(trade.boughtAt || "—")}
            · ဝယ်ဈေး $${Number(trade.buyPrice).toLocaleString()}
            · ဝယ်ငွေ ${plainMoney(trade.buyUsd)}
            ${trade.note ? ` · ${escapeHtml(trade.note)}` : ""}
          </p>
        </div>
        <div class="actions">
          ${
            trade.status === "closed"
              ? ""
              : `<button type="button" class="primary-btn sell-btn" data-id="${escapeHtml(
                  trade.id
                )}" data-remaining="${trade.remainingUsd}">ရောင်းမည်</button>`
          }
          <button type="button" class="danger-btn delete-btn" data-id="${escapeHtml(
            trade.id
          )}">ဖျက်မည်</button>
        </div>
      </div>
      <div class="metrics">
        <div>
          <span>စုစုပေါင်း P&amp;L</span>
          <strong class="${pnlClass(trade.totalPnL)}">${money(trade.totalPnL)}</strong>
        </div>
        <div>
          <span>ရရှိပြီး / မရရှိသေး</span>
          <strong>
            <span class="${pnlClass(trade.realizedPnL)}">${money(trade.realizedPnL)}</span>
            /
            <span class="${pnlClass(trade.unrealizedPnL)}">${money(trade.unrealizedPnL)}</span>
          </strong>
        </div>
        <div>
          <span>ကျန်ရှိ / လက်ရှိတန်ဖိုး</span>
          <strong>${plainMoney(trade.remainingUsd)} / ${plainMoney(trade.openValue)}</strong>
        </div>
      </div>
      ${sellsHtml}
    `;

    els.trades.appendChild(card);
  }
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function loadSummary() {
  setStatus("ဒေတာ ဖတ်နေသည်…");
  const res = await fetch("/api/summary");
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Failed to load summary");
  }

  els.btcPrice.textContent =
    data.currentBtcPrice != null
      ? `$${Number(data.currentBtcPrice).toLocaleString(undefined, {
          maximumFractionDigits: 2,
        })}`
      : "မရရှိသေး";

  if (data.priceError) {
    els.priceMeta.textContent = ` (ဈေးနှုန်း API ချို့ယွင်း: ${data.priceError})`;
  } else if (data.priceFetchedAt) {
    els.priceMeta.textContent = ` · အပ်ဒိတ် ${new Date(data.priceFetchedAt).toLocaleString()}`;
  } else {
    els.priceMeta.textContent = "";
  }

  applyTotals(data.totals);
  renderTrades(data.trades);
  setStatus(
    data.priceError && data.currentBtcPrice == null
      ? "BTC ဈေး မရသေးသောကြောင့် ဖွင့်ထားသော ပို့စ်ရှင်း P&L ကို မတွက်နိုင်သေးပါ။"
      : "အဆင်သင့်ဖြစ်ပါပြီ။"
  );
  return data;
}

els.buyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(els.buyForm);
  const body = {
    buyPrice: form.get("buyPrice"),
    buyUsd: form.get("buyUsd"),
    boughtAt: form.get("boughtAt") || undefined,
    note: form.get("note") || "",
  };

  try {
    const res = await fetch("/api/trades", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Save failed");
    els.buyForm.reset();
    await loadSummary();
    setStatus("ဝယ်ယူမှု မှတ်ပြီးပါပြီ။");
  } catch (err) {
    setStatus(err.message, true);
  }
});

els.trades.addEventListener("click", (event) => {
  const sellBtn = event.target.closest(".sell-btn");
  const deleteBtn = event.target.closest(".delete-btn");

  if (sellBtn) {
    const remaining = Number(sellBtn.dataset.remaining);
    els.sellForm.tradeId.value = sellBtn.dataset.id;
    els.sellForm.sellUsd.value = "";
    els.sellForm.sellUsd.max = String(remaining);
    els.sellForm.sellPrice.value = "";
    els.sellForm.note.value = "";
    els.sellForm.soldAt.value = "";
    els.sellContext.textContent = `ကျန်ရှိ မူလဝယ်ငွေ: $${remaining.toFixed(
      2
    )} — ရောင်းငွေသည် ဤပမာဏထက် မကျော်ရပါ။`;
    els.sellDialog.showModal();
    return;
  }

  if (deleteBtn) {
    const id = deleteBtn.dataset.id;
    if (!confirm(`မှတ်တမ်း #${id} ကို ဖျက်မလား?`)) return;
    fetch(`/api/trades/${id}`, { method: "DELETE" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Delete failed");
        await loadSummary();
        setStatus("မှတ်တမ်း ဖျက်ပြီးပါပြီ။");
      })
      .catch((err) => setStatus(err.message, true));
  }
});

els.sellForm.addEventListener("submit", async (event) => {
  const submitter = event.submitter;
  if (!submitter || submitter.value !== "confirm") {
    return;
  }
  event.preventDefault();

  const form = new FormData(els.sellForm);
  const tradeId = form.get("tradeId");
  const body = {
    sellUsd: form.get("sellUsd"),
    sellPrice: form.get("sellPrice"),
    soldAt: form.get("soldAt") || undefined,
    note: form.get("note") || "",
  };

  try {
    const res = await fetch(`/api/trades/${tradeId}/sells`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Sell failed");
    els.sellDialog.close();
    await loadSummary();
    setStatus("ရောင်းမှု မှတ်ပြီးပါပြီ။");
  } catch (err) {
    setStatus(err.message, true);
  }
});

els.refreshBtn.addEventListener("click", () => {
  loadSummary().catch((err) => setStatus(err.message, true));
});

loadSummary().catch((err) => setStatus(err.message, true));
