/* ==========================================================================
   YourJournal — server.js
   Zero-dependency Node HTTP server: static files + journal API.

   Run:  node server.js        (then open http://localhost:3000)
   Data: journal-data.json     (accounts, closed trades, open positions, broker feed)
   ========================================================================== */

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const DATA_FILE = path.join(__dirname, 'journal-data.json');
const POLL_MS = Number(process.env.BROKER_POLL_MS) || 15000;

const DEFAULT_DATA = {
  account: {
    id: 'main',
    name: 'Main Account',
    broker: 'Demo Broker',
    startingBalance: 10000,
    currency: 'USD',
    defaultRiskPct: 1,
  },
  closedTradesHistory: [],
  openPositions: [],
  brokerAccounts: [],
  connections: {},
  brokerFeed: {
    closedPositions: [],
    openPositions: [],
    syncedIds: [],
    lastOpenSignature: '',
  },
};

function readData() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      writeData(DEFAULT_DATA);
      return JSON.parse(JSON.stringify(DEFAULT_DATA));
    }
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return {
      account: { ...DEFAULT_DATA.account, ...(parsed.account || {}) },
      closedTradesHistory: Array.isArray(parsed.closedTradesHistory) ? parsed.closedTradesHistory : [],
      openPositions: Array.isArray(parsed.openPositions) ? parsed.openPositions : [],
      brokerAccounts: Array.isArray(parsed.brokerAccounts) ? parsed.brokerAccounts : [],
      connections: parsed.connections && typeof parsed.connections === 'object' ? parsed.connections : {},
      brokerFeed: {
        closedPositions: Array.isArray(parsed.brokerFeed?.closedPositions) ? parsed.brokerFeed.closedPositions : [],
        openPositions: Array.isArray(parsed.brokerFeed?.openPositions) ? parsed.brokerFeed.openPositions : [],
        syncedIds: Array.isArray(parsed.brokerFeed?.syncedIds) ? parsed.brokerFeed.syncedIds : [],
        lastOpenSignature: typeof parsed.brokerFeed?.lastOpenSignature === 'string' ? parsed.brokerFeed.lastOpenSignature : '',
      },
    };
  } catch (error) {
    console.error('[journal] Could not read data file:', error.message);
    return JSON.parse(JSON.stringify(DEFAULT_DATA));
  }
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function closedPnl(trade) {
  const move = number(trade.exit) - number(trade.entry);
  return (trade.side === 'short' ? -move : move) * number(trade.size);
}

function equityOf(data) {
  const realized = data.closedTradesHistory.reduce((total, trade) => total + closedPnl(trade), 0);
  const unrealized = data.openPositions.reduce((total, position) => total + number(position.unrealizedPnl), 0);
  return number(data.account.startingBalance) + realized + unrealized;
}

function normalizeTrade(input) {
  const entry = number(input.entry);
  const exit = number(input.exit);
  const size = number(input.size);
  const side = input.side === 'short' ? 'short' : 'long';
  return {
    id: String(input.id || `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
    created: number(input.created, Date.now()),
    date: input.date || new Date().toISOString().slice(0, 10),
    symbol: String(input.symbol || '—').toUpperCase(),
    side,
    setup: String(input.setup || ''),
    entry,
    exit,
    size,
    risk: number(input.risk) > 0 ? number(input.risk) : 0,
    stopLoss: number(input.stopLoss) > 0 ? number(input.stopLoss) : 0,
    manualRisk: number(input.manualRisk) > 0 ? number(input.manualRisk) : 0,
    pnl: closedPnl({ side, entry, exit, size }),
    source: input.source || 'manual',
  };
}

/* Broker sync: the broker writes closed positions / open positions to the
   brokerFeed section of journal-data.json. Newly closed positions are ingested
   once, added to closedTradesHistory, and equity is recalculated immediately. */
function ingestBrokerFeed(data) {
  const feed = data.brokerFeed;
  const synced = new Set(feed.syncedIds);
  let changed = false;

  feed.closedPositions.forEach((position) => {
    const id = String(position.id || '');
    if (!id || synced.has(id)) return;
    const trade = normalizeTrade({
      id: `broker-${id}`,
      date: position.closedAt ? String(position.closedAt).slice(0, 10) : new Date().toISOString().slice(0, 10),
      symbol: position.symbol,
      side: position.side || position.type,
      entry: position.entry,
      exit: position.exitPrice || position.exit,
      size: position.size,
      risk: position.risk,
      setup: position.setup || 'Broker sync',
      stopLoss: position.stopLoss,
      manualRisk: position.manualRisk,
      source: 'broker',
    });
    data.closedTradesHistory.push(trade);
    synced.add(id);
    changed = true;
    console.log(`[broker] Closed ${trade.symbol}: ${trade.pnl >= 0 ? '+' : ''}${trade.pnl.toFixed(2)}`);
  });

  const openSignature = JSON.stringify(feed.openPositions || []);
  if (openSignature !== (feed.lastOpenSignature || '')) {
    data.openPositions = (feed.openPositions || []).map((position) => ({
      id: String(position.id || `open-${Date.now()}`),
      symbol: String(position.symbol || '—').toUpperCase(),
      side: position.side === 'short' ? 'short' : 'long',
      size: number(position.size),
      entry: number(position.entry),
      currentPrice: number(position.currentPrice || position.entry),
      unrealizedPnl: number(position.unrealizedPnl),
      updatedAt: Date.now(),
    }));
    feed.lastOpenSignature = openSignature;
    changed = true;
  }

  feed.syncedIds = [...synced];
  return changed;
}

function snapshot(data) {
  return {
    account: data.account,
    activeAccountId: data.account.id,
    closedTradesHistory: data.closedTradesHistory,
    openPositions: data.openPositions,
    currentAccountEquity: equityOf(data),
    serverTime: Date.now(),
  };
}

function brokerAccountKey(broker, accountId) {
  return `${String(broker).toLowerCase()}|${String(accountId)}`;
}

function findBrokerAccount(data, broker, accountId) {
  const key = brokerAccountKey(broker, accountId);
  return data.brokerAccounts.find((item) => brokerAccountKey(item.broker, item.accountId) === key);
}

function liveSyncPayload(data, email) {
  const connection = email ? data.connections[email] : null;
  if (!connection || connection.active === false) {
    return { connected: false, connection: null, closedTradesHistory: [], openPositions: [], currentAccountEquity: number(data.account.startingBalance) };
  }
  const account = findBrokerAccount(data, connection.broker, connection.accountId);
  const closedTradesHistory = account?.closedTrades || [];
  const realized = closedTradesHistory.reduce((total, trade) => total + closedPnl(trade), 0);
  return {
    connected: true,
    connection,
    closedTradesHistory,
    openPositions: account?.openPositions || [],
    currentAccountEquity: number(data.account.startingBalance) + realized,
    serverTime: Date.now(),
  };
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  response.end(body);
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) request.destroy();
    });
    request.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (error) {
        reject(error);
      }
    });
    request.on('error', reject);
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function serveStatic(response, pathname) {
  const relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const filePath = path.resolve(__dirname, relative);
  if (!filePath.startsWith(__dirname + path.sep) && filePath !== __dirname) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }
    response.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    response.end(content);
  });
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);

  try {
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/broker/live-sync' && request.method === 'GET') {
        const data = readData();
        sendJson(response, 200, liveSyncPayload(data, url.searchParams.get('email')));
        return;
      }

      if (url.pathname === '/api/broker/live-sync' && request.method === 'POST') {
        const body = await readBody(request);
        if (!body.email || !body.broker || !body.accountId) {
          sendJson(response, 400, { error: 'email, broker and accountId are required' });
          return;
        }
        const data = readData();
        const connection = {
          broker: String(body.broker),
          accountId: String(body.accountId),
          active: body.active !== false,
        };
        data.connections[body.email] = connection;
        let brokerAccount = findBrokerAccount(data, connection.broker, connection.accountId);
        if (!brokerAccount) {
          brokerAccount = { broker: connection.broker, accountId: connection.accountId, closedTrades: [], openPositions: [] };
          data.brokerAccounts.push(brokerAccount);
        }
        if (body.closedTrade) {
          brokerAccount.closedTrades.push(normalizeTrade({ ...body.closedTrade, broker: connection.broker, accountId: connection.accountId }));
        }
        if (Array.isArray(body.closedTrades)) {
          brokerAccount.closedTrades = body.closedTrades.map((trade) => normalizeTrade({ ...trade, broker: connection.broker, accountId: connection.accountId }));
        }
        if (Array.isArray(body.openPositions)) brokerAccount.openPositions = body.openPositions;
        writeData(data);
        sendJson(response, 200, liveSyncPayload(data, body.email));
        return;
      }

      if (request.method === 'GET' && url.pathname === '/api/journal') {
        const data = readData();
        if (ingestBrokerFeed(data)) writeData(data);
        sendJson(response, 200, snapshot(data));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/account') {
        const body = await readBody(request);
        const data = readData();
        if (body.startingBalance !== undefined) {
          data.account.startingBalance = Math.max(0, number(body.startingBalance));
        }
        if (body.name) data.account.name = String(body.name);
        if (body.broker) data.account.broker = String(body.broker);
        if (body.defaultRiskPct !== undefined) {
          data.account.defaultRiskPct = Math.min(100, Math.max(0.1, number(body.defaultRiskPct, 1)));
        }
        writeData(data);
        sendJson(response, 200, snapshot(data));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/trades/replace') {
        const body = await readBody(request);
        if (!Array.isArray(body.closedTradesHistory)) {
          sendJson(response, 400, { error: 'closedTradesHistory must be an array' });
          return;
        }
        const data = readData();
        data.closedTradesHistory = body.closedTradesHistory.map(normalizeTrade);
        writeData(data);
        sendJson(response, 200, snapshot(data));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/trades/close') {
        const body = await readBody(request);
        const data = readData();
        const trade = normalizeTrade(body.trade || body);
        if (!data.closedTradesHistory.some((item) => String(item.id) === trade.id)) {
          data.closedTradesHistory.push(trade);
        }
        writeData(data);
        sendJson(response, 200, snapshot(data));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/open-positions') {
        const body = await readBody(request);
        if (!Array.isArray(body.openPositions)) {
          sendJson(response, 400, { error: 'openPositions must be an array' });
          return;
        }
        const data = readData();
        data.openPositions = body.openPositions;
        writeData(data);
        sendJson(response, 200, snapshot(data));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/broker/sync') {
        const data = readData();
        const changed = ingestBrokerFeed(data);
        if (changed) writeData(data);
        sendJson(response, 200, { ...snapshot(data), ingested: changed });
        return;
      }

      sendJson(response, 404, { error: 'Unknown API route' });
      return;
    }

    serveStatic(response, url.pathname);
  } catch (error) {
    console.error('[server] Request failed:', error.message);
    sendJson(response, 500, { error: 'Internal server error' });
  }
});

// Poll the broker feed so closed positions become closed trades automatically.
setInterval(() => {
  try {
    const data = readData();
    if (ingestBrokerFeed(data)) {
      writeData(data);
      console.log('[broker] Feed synced — equity now', equityOf(data).toFixed(2));
    }
  } catch (error) {
    console.error('[broker] Poll failed:', error.message);
  }
}, POLL_MS);

if (!fs.existsSync(DATA_FILE)) writeData(DEFAULT_DATA);

server.listen(PORT, () => {
  console.log(`YourJournal running at http://localhost:${PORT}`);
  console.log(`Journal data: ${DATA_FILE}`);
  console.log(`Broker poll every ${POLL_MS / 1000}s — add closed positions to brokerFeed.closedPositions in journal-data.json`);
});
