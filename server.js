const express = require('express');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const QRCode = require('qrcode');
const { readDb, writeDb } = require('./data/store');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const IS_SERVERLESS = Boolean(process.env.VERCEL);

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Active SSE clients (used when running as a persistent Node server)
const sseClients = new Set();

function broadcastEvent(eventName, payload) {
  if (IS_SERVERLESS || sseClients.size === 0) return;
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(data);
    } catch {
      sseClients.delete(res);
    }
  }
}

if (!IS_SERVERLESS && require.main === module) {
  setInterval(() => {
    for (const res of sseClients) {
      try {
        res.write(': ping\n\n');
      } catch {
        sseClients.delete(res);
      }
    }
  }, 25000);
}

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        addresses.push({ interface: name, address: net.address });
      }
    }
  }
  return addresses;
}

function buildOrderLines(rawItems, menu) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { error: 'Your cart is empty.' };
  }

  const menuMap = new Map(menu.map((item) => [item.id, item]));
  const items = [];
  let totalAmount = 0;
  let maxPrepMinutes = 0;

  for (const entry of rawItems) {
    const menuItem = menuMap.get(entry.id);
    const qty = Number(entry.qty);
    if (!menuItem) {
      return { error: `Unknown menu item: ${entry.id}` };
    }
    if (!menuItem.available) {
      return { error: `${menuItem.name} is currently sold out.` };
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      return { error: `Invalid quantity for ${menuItem.name}.` };
    }

    const lineTotal = menuItem.price * qty;
    totalAmount += lineTotal;
    maxPrepMinutes = Math.max(maxPrepMinutes, menuItem.prepMinutes || 5);
    items.push({
      id: menuItem.id,
      name: menuItem.name,
      price: menuItem.price,
      qty,
      lineTotal
    });
  }

  const extraMinutes = Math.min(10, Math.max(0, items.length - 1) * 2);
  const estimatedMinutes = maxPrepMinutes + extraMinutes;

  return { items, subtotalAmount: totalAmount, totalAmount, estimatedMinutes };
}

function applyVoucher(voucherCode, subtotal, vouchers = []) {
  const clean = typeof voucherCode === 'string' ? voucherCode.trim().toUpperCase() : '';
  if (!clean) {
    return { voucher: null, discountAmount: 0, finalAmount: subtotal };
  }
  const voucher = vouchers.find((v) => v.active && v.code.toUpperCase() === clean);
  if (!voucher) {
    return { error: `Voucher "${clean}" is invalid or expired.` };
  }
  if (subtotal < (voucher.minOrder || 0)) {
    return { error: `Add ₹${voucher.minOrder - subtotal} more to apply ${voucher.code} (min ₹${voucher.minOrder}).` };
  }
  let discount = 0;
  if (voucher.type === 'percent') {
    discount = Math.round((subtotal * voucher.value) / 100);
    if (voucher.maxDiscount) discount = Math.min(discount, voucher.maxDiscount);
  } else {
    discount = voucher.value;
  }
  discount = Math.max(0, Math.min(subtotal, discount));
  return {
    voucher,
    discountAmount: discount,
    finalAmount: subtotal - discount
  };
}

function getTableStates(tables = [], orders = []) {
  const activeStatuses = ['pending', 'preparing', 'ready'];
  const map = {};
  for (const t of tables) {
    map[String(t.id)] = { status: 'available', orderNumber: null };
  }
  for (const o of orders) {
    if (!activeStatuses.includes(o.status)) continue;
    const key = String(o.tableNumber);
    map[key] = { status: o.status, orderNumber: o.orderNumber };
  }
  return map;
}

const STATUS_MESSAGES = {
  pending: 'Order received and sent to the kitchen.',
  preparing: 'Cook has started preparing your order.',
  ready: 'Order is READY! Please collect or wait for serving.',
  served: 'Order served. Enjoy your meal!',
  cancelled: 'Order was cancelled.'
};

// Page routes
app.get('/kitchen', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'kitchen.html'));
});

app.get('/admin', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// Real-time SSE stream (falls back cleanly to polling in serverless environments)
app.get('/api/events', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: IS_SERVERLESS ? 'close' : 'keep-alive',
    'X-Accel-Buffering': 'no'
  });

  if (IS_SERVERLESS) {
    res.write(`event: serverless\ndata: ${JSON.stringify({ polling: true })}\n\n`);
    res.end();
    return;
  }

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, time: new Date().toISOString() })}\n\n`);
  sseClients.add(res);

  req.on('close', () => {
    sseClients.delete(res);
  });
});

// Network info for QR base URL
app.get('/api/network-info', (req, res) => {
  const lanAddresses = getLanAddresses();
  const hostHeader = req.get('host') || `localhost:${PORT}`;
  const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  res.json({
    port: PORT,
    requestOrigin: `${protocol}://${hostHeader}`,
    lanAddresses
  });
});

// Menu, tables, vouchers, cafe settings
app.get('/api/menu', async (_req, res, next) => {
  try {
    const db = await readDb();
    const categories = [...new Set(db.menu.map((item) => item.category))];
    res.json({
      cafe: db.cafe,
      tables: db.tables,
      tableStates: getTableStates(db.tables, db.orders),
      vouchers: (db.vouchers || []).filter((v) => v.active),
      categories,
      menu: db.menu
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/vouchers/validate', async (req, res, next) => {
  try {
    const db = await readDb();
    const { code, items } = req.body || {};
    const built = buildOrderLines(items, db.menu);
    if (built.error) {
      return res.status(400).json({ error: built.error });
    }
    const result = applyVoucher(code, built.subtotalAmount, db.vouchers);
    if (result.error) {
      return res.status(400).json({ error: result.error });
    }
    res.json({
      valid: true,
      voucher: result.voucher,
      subtotalAmount: built.subtotalAmount,
      discountAmount: result.discountAmount,
      finalAmount: result.finalAmount
    });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/cafe', async (req, res, next) => {
  try {
    const db = await readDb();
    const { name, tagline, upiId, upiPayeeName } = req.body || {};
    if (typeof name === 'string' && name.trim()) db.cafe.name = name.trim().slice(0, 80);
    if (typeof tagline === 'string') db.cafe.tagline = tagline.trim().slice(0, 140);
    if (typeof upiId === 'string' && upiId.trim()) db.cafe.upiId = upiId.trim().slice(0, 80);
    if (typeof upiPayeeName === 'string' && upiPayeeName.trim()) {
      db.cafe.upiPayeeName = upiPayeeName.trim().slice(0, 80);
    }
    await writeDb(db);
    broadcastEvent('menu_updated', { cafe: db.cafe });
    res.json({ cafe: db.cafe });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/menu/:id', async (req, res, next) => {
  try {
    const db = await readDb();
    const item = db.menu.find((m) => m.id === req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Menu item not found.' });
    }
    const { available, price } = req.body || {};
    if (typeof available === 'boolean') item.available = available;
    if (typeof price === 'number' && price > 0) item.price = Math.round(price);
    await writeDb(db);
    broadcastEvent('menu_updated', { item });
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

app.post('/api/tables', async (req, res, next) => {
  try {
    const db = await readDb();
    const { label, area } = req.body || {};
    const maxId = db.tables.reduce((max, t) => Math.max(max, Number(t.id) || 0), 0);
    const newId = maxId + 1;
    const table = {
      id: newId,
      label: typeof label === 'string' && label.trim() ? label.trim().slice(0, 40) : `Table ${newId}`,
      area: typeof area === 'string' && area.trim() ? area.trim().slice(0, 40) : 'Main Seating'
    };
    db.tables.push(table);
    await writeDb(db);
    res.status(201).json({ table, tables: db.tables });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/tables/:id', async (req, res, next) => {
  try {
    const db = await readDb();
    const targetId = Number(req.params.id);
    const before = db.tables.length;
    db.tables = db.tables.filter((t) => Number(t.id) !== targetId);
    if (db.tables.length === before) {
      return res.status(404).json({ error: 'Table not found.' });
    }
    await writeDb(db);
    res.json({ tables: db.tables });
  } catch (err) {
    next(err);
  }
});

// QR Code generator
app.get('/api/qr', async (req, res) => {
  try {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const table = typeof req.query.table === 'string' ? req.query.table.trim() : '';
    const baseUrl = typeof req.query.baseUrl === 'string' ? req.query.baseUrl.trim().replace(/\/+$/, '') : '';

    let targetUrl = rawUrl;
    if (!targetUrl) {
      const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
      const origin = baseUrl || `${protocol}://${req.get('host')}`;
      targetUrl = table ? `${origin}/?table=${encodeURIComponent(table)}` : origin;
    }

    const dataUrl = await QRCode.toDataURL(targetUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: '#1f1610',
        light: '#ffffff'
      }
    });

    res.json({ targetUrl, dataUrl });
  } catch {
    res.status(500).json({ error: 'Failed to generate QR code.' });
  }
});

// Online Payment Intent (UPI / Gateway ready)
app.post('/api/payments/create-intent', async (req, res) => {
  try {
    const db = await readDb();
    const { items, tableNumber, voucherCode } = req.body || {};
    const built = buildOrderLines(items, db.menu);
    if (built.error) {
      return res.status(400).json({ error: built.error });
    }

    const voucherApplied = applyVoucher(voucherCode, built.subtotalAmount, db.vouchers);
    if (voucherApplied.error) {
      return res.status(400).json({ error: voucherApplied.error });
    }

    const payableAmount = voucherApplied.finalAmount;
    const intentId = `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const upiId = db.cafe.upiId || 'tapribrew@upi';
    const payeeName = db.cafe.upiPayeeName || db.cafe.name || 'Roadside Cafe';
    const note = `Table ${tableNumber || 'Counter'} Order ${intentId}`;

    const upiUri =
      `upi://pay?pa=${encodeURIComponent(upiId)}` +
      `&pn=${encodeURIComponent(payeeName)}` +
      `&am=${payableAmount.toFixed(2)}` +
      `&cu=INR` +
      `&tn=${encodeURIComponent(note)}`;

    const qrDataUrl = await QRCode.toDataURL(upiUri, {
      width: 260,
      margin: 2,
      color: { dark: '#1f1610', light: '#ffffff' }
    });

    const intent = {
      intentId,
      amount: payableAmount,
      subtotalAmount: built.subtotalAmount,
      discountAmount: voucherApplied.discountAmount,
      voucherCode: voucherApplied.voucher ? voucherApplied.voucher.code : null,
      tableNumber: String(tableNumber || 'Counter'),
      status: 'pending',
      upiUri,
      createdAt: new Date().toISOString(),
      paidAt: null,
      providerRef: null
    };

    db.paymentIntents[intentId] = intent;
    await writeDb(db);

    res.status(201).json({
      intentId,
      amount: intent.amount,
      subtotalAmount: intent.subtotalAmount,
      discountAmount: intent.discountAmount,
      voucherCode: intent.voucherCode,
      upiId,
      payeeName,
      upiUri,
      qrDataUrl
    });
  } catch {
    res.status(500).json({ error: 'Could not initialize online payment.' });
  }
});

app.post('/api/payments/verify', async (req, res, next) => {
  try {
    const db = await readDb();
    const { intentId, methodLabel, transactionRef } = req.body || {};
    const intent = db.paymentIntents[intentId];
    if (!intent) {
      return res.status(404).json({ error: 'Payment session not found.' });
    }
    if (intent.status === 'paid') {
      return res.json({ intent });
    }

    intent.status = 'paid';
    intent.paidAt = new Date().toISOString();
    intent.methodLabel = typeof methodLabel === 'string' && methodLabel.trim() ? methodLabel.trim() : 'UPI / Online';
    intent.providerRef =
      typeof transactionRef === 'string' && transactionRef.trim()
        ? transactionRef.trim()
        : `TXN${Date.now().toString().slice(-8)}`;

    await writeDb(db);
    res.json({ intent });
  } catch (err) {
    next(err);
  }
});

// Orders API
app.get('/api/orders', async (req, res, next) => {
  try {
    const db = await readDb();
    let orders = [...db.orders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    if (req.query.status) {
      const allowed = String(req.query.status).split(',');
      orders = orders.filter((o) => allowed.includes(o.status));
    }
    if (req.query.table) {
      orders = orders.filter((o) => String(o.tableNumber) === String(req.query.table));
    }
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

app.get('/api/orders/:id', async (req, res, next) => {
  try {
    const db = await readDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

app.post('/api/orders', async (req, res, next) => {
  try {
    const db = await readDb();
    const {
      tableNumber,
      customerName,
      customerPhone,
      notes,
      items,
      paymentMethod,
      paymentIntentId,
      voucherCode
    } = req.body || {};

    const tableStr = String(tableNumber || '').trim();
    if (!tableStr) {
      return res.status(400).json({ error: 'Table number is required.' });
    }
    if (paymentMethod !== 'cash' && paymentMethod !== 'online') {
      return res.status(400).json({ error: 'Payment method must be cash or online.' });
    }

    const built = buildOrderLines(items, db.menu);
    if (built.error) {
      return res.status(400).json({ error: built.error });
    }

    const voucherApplied = applyVoucher(voucherCode, built.subtotalAmount, db.vouchers);
    if (voucherApplied.error) {
      return res.status(400).json({ error: voucherApplied.error });
    }

    const finalAmount = voucherApplied.finalAmount;

    let paymentStatus = 'cash_due';
    let paymentDetails = {
      method: 'cash',
      label: 'Cash (Pay at Counter / Table)',
      paidAt: null,
      intentId: null,
      transactionRef: null
    };

    if (paymentMethod === 'online') {
      const intent = paymentIntentId ? db.paymentIntents[paymentIntentId] : null;
      if (!intent || intent.status !== 'paid') {
        return res.status(400).json({
          error: 'Online payment must be completed before sending the order to the kitchen.'
        });
      }
      if (intent.amount !== finalAmount) {
        return res.status(400).json({
          error: 'Cart total changed after payment was created. Please retry payment.'
        });
      }
      if (intent.usedByOrderId) {
        return res.status(400).json({ error: 'This payment has already been used for another order.' });
      }

      paymentStatus = 'paid';
      paymentDetails = {
        method: 'online',
        label: intent.methodLabel || 'Online / UPI',
        paidAt: intent.paidAt,
        intentId: intent.intentId,
        transactionRef: intent.providerRef
      };
    }

    const now = new Date().toISOString();
    const orderNumber = db.nextOrderNumber++;
    const orderId = `ORD-${orderNumber}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const order = {
      id: orderId,
      orderNumber,
      tableNumber: tableStr,
      customerName: typeof customerName === 'string' ? customerName.trim().slice(0, 60) : '',
      customerPhone: typeof customerPhone === 'string' ? customerPhone.trim().slice(0, 20) : '',
      notes: typeof notes === 'string' ? notes.trim().slice(0, 200) : '',
      items: built.items,
      subtotalAmount: built.subtotalAmount,
      discountAmount: voucherApplied.discountAmount,
      voucherCode: voucherApplied.voucher ? voucherApplied.voucher.code : null,
      totalAmount: finalAmount,
      estimatedMinutes: built.estimatedMinutes,
      paymentMethod,
      paymentStatus,
      paymentDetails,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
      statusHistory: [
        {
          status: 'pending',
          at: now,
          message: STATUS_MESSAGES.pending
        }
      ]
    };

    if (paymentMethod === 'online' && paymentIntentId && db.paymentIntents[paymentIntentId]) {
      db.paymentIntents[paymentIntentId].usedByOrderId = order.id;
    }

    db.orders.push(order);
    await writeDb(db);

    broadcastEvent('order_created', { order });
    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/orders/:id/status', async (req, res, next) => {
  try {
    const db = await readDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const { status, note } = req.body || {};
    const validStatuses = ['pending', 'preparing', 'ready', 'served', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid order status.' });
    }

    if (order.status === status) {
      return res.json({ order });
    }

    const now = new Date().toISOString();
    order.status = status;
    order.updatedAt = now;
    order.statusHistory.push({
      status,
      at: now,
      message: typeof note === 'string' && note.trim() ? note.trim() : STATUS_MESSAGES[status]
    });

    await writeDb(db);
    broadcastEvent('order_updated', { order });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/orders/:id/payment', async (req, res, next) => {
  try {
    const db = await readDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const { paymentStatus } = req.body || {};
    if (paymentStatus !== 'paid' && paymentStatus !== 'cash_due') {
      return res.status(400).json({ error: 'Invalid paymentStatus.' });
    }

    const now = new Date().toISOString();
    order.paymentStatus = paymentStatus;
    order.updatedAt = now;
    if (paymentStatus === 'paid') {
      order.paymentDetails.paidAt = now;
      if (order.paymentMethod === 'cash') {
        order.paymentDetails.label = 'Cash (Collected)';
      }
    } else {
      order.paymentDetails.paidAt = null;
    }

    await writeDb(db);
    broadcastEvent('order_updated', { order });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' });
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Roadside Cafe server running at http://localhost:${PORT}`);
  });
}

module.exports = app;
