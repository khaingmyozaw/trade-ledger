const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "data");
const DATA_FILE = path.join(DATA_DIR, "trades.json");

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    writeStore({ trades: [] });
  }
}

function readStore() {
  ensureStore();
  const raw = fs.readFileSync(DATA_FILE, "utf8");
  try {
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.trades)) {
      return { trades: [] };
    }
    return data;
  } catch {
    return { trades: [] };
  }
}

function writeStore(data) {
  ensureStore();
  const tmp = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, DATA_FILE);
}

function nextId(trades) {
  const max = trades.reduce((acc, t) => Math.max(acc, Number(t.id) || 0), 0);
  return String(max + 1);
}

module.exports = {
  DATA_FILE,
  readStore,
  writeStore,
  nextId,
};
