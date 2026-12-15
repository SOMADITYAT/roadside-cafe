require('dotenv').config();
const express = require('express');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const QRCode = require('qrcode');
const store = require('./data/store');
const auth = require('./auth');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const IS_SERVERLESS = Boolean(process.env.VERCEL);

app.use(express.json({ limit: '1mb' }));
app.use((req,res,next)=>{if(['/admin.html','/kitchen.html','/super-admin.html'].includes(req.path))return res.status(404).end();return express.static(path.join(__dirname,'public'))(req,res,next)});
app.get('/cook/login',(_req,res)=>res.sendFile(path.join(__dirname,'public','cook-login.html')));
app.get('/admin/login',(_req,res)=>res.sendFile(path.join(__dirname,'public','admin-login.html')));
app.get('/super-admin/login',(_req,res)=>res.sendFile(path.join(__dirname,'public','super-admin-login.html')));
app.post('/api/auth/login',auth.login);app.post('/api/auth/logout',auth.logout);
app.get('/api/auth/me',auth.requireAuth,(req,res)=>res.json({user:{id:req.staff.sub,email:req.staff.email,name:req.staff.name,role:req.staff.role}}));
app.post('/api/auth/staff',auth.requireAuth,auth.allowRoles('super_admin'),auth.createStaff);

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
    return { error: 'Your bag is empty.' };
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
    return { error: `Add ₹${voucher.minOrder - subtotal} more to use ${voucher.code} (min ₹${voucher.minOrder}).` };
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
  pending: 'Order received by kitchen',
  preparing: 'Kitchen is preparing your order',
  ready: 'Order is ready for pickup / table service',
  served: 'Order served',
  cancelled: 'Order cancelled'
};

// Page routes
app.get('/kitchen', auth.requirePage('cook','/cook/login'), (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'kitchen.html'));
});

app.get('/admin', auth.requirePage('admin','/admin/login'), (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/super-admin',auth.requirePage('super_admin','/super-admin/login'),(_req,res)=>res.sendFile(path.join(__dirname,'public','super-admin.html')));

// Backend status & public config
app.get('/api/health', (_req, res) => {
  const info = store.getBackendInfo();
  res.json({
    ok: true,
    backend: info.backend,
    supabaseConfigured: info.supabaseConfigured,
    serverless: IS_SERVERLESS
  });
});

// Real-time SSE stream
app.get('/api/events', auth.requireAuth, auth.allowRoles('cook','admin','super_admin'), (req, res) => {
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

app.get('/api/network-info', (req, res) => {
  const lanAddresses = getLanAddresses();
  const hostHeader = req.get('host') || `localhost:${PORT}`;
  const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const backend = store.getBackendInfo();
  res.json({
    port: PORT,
    requestOrigin: `${protocol}://${hostHeader}`,
    lanAddresses,
    backend: backend.backend,
    supabaseConfigured: backend.supabaseConfigured
  });
});

// Catalog
app.get('/api/menu', async (_req, res, next) => {
  try {
    const catalog = await store.getCatalog();
    const categories = [...new Set(catalog.menu.map((item) => item.category))];
    const backend = store.getBackendInfo();
    res.json({
      cafe: catalog.cafe,
      tables: catalog.tables,
      tableStates: getTableStates(catalog.tables, catalog.orders),
      vouchers: (catalog.vouchers || []).filter((v) => v.active),
      categories,
      menu: catalog.menu,
      backend: backend.backend
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/vouchers/validate', async (req, res, next) => {
  try {
    const catalog = await store.getCatalog();
    const { code, items } = req.body || {};
    const built = buildOrderLines(items, catalog.menu);
    if (built.error) {
      return res.status(400).json({ error: built.error });
    }
    const result = applyVoucher(code, built.subtotalAmount, catalog.vouchers);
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

app.patch('/api/cafe', auth.requireAuth, auth.allowRoles('admin','super_admin'), async (req, res, next) => {
  try {
    const { name, tagline, upiId, upiPayeeName } = req.body || {};
    const patch = {};
    if (typeof name === 'string' && name.trim()) patch.name = name.trim().slice(0, 80);
    if (typeof tagline === 'string') patch.tagline = tagline.trim().slice(0, 140);
    if (typeof upiId === 'string' && upiId.trim()) patch.upiId = upiId.trim().slice(0, 80);
    if (typeof upiPayeeName === 'string' && upiPayeeName.trim()) {
      patch.upiPayeeName = upiPayeeName.trim().slice(0, 80);
    }
    const cafe = await store.updateCafe(patch);
    broadcastEvent('menu_updated', { cafe });
    res.json({ cafe });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/menu/:id', auth.requireAuth, auth.allowRoles('admin','super_admin'), async (req, res, next) => {
  try {
    const { available, price } = req.body || {};
    const patch = {};
    if (typeof available === 'boolean') patch.available = available;
    if (typeof price === 'number' && price > 0) patch.price = Math.round(price);
    const item = await store.updateMenuItem(req.params.id, patch);
    if (!item) {
      return res.status(404).json({ error: 'Menu item not found.' });
    }
    broadcastEvent('menu_updated', { item });
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

app.post('/api/tables', auth.requireAuth, auth.allowRoles('admin','super_admin'), async (req, res, next) => {
  try {
    const { label, area, seats } = req.body || {};
    const out = await store.addTable({
      label: typeof label === 'string' && label.trim() ? label.trim().slice(0, 40) : '',
      area: typeof area === 'string' && area.trim() ? area.trim().slice(0, 40) : 'Main Floor',
      seats: Number(seats) || 4
    });
    res.status(201).json(out);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/tables/:id', auth.requireAuth, auth.allowRoles('admin','super_admin'), async (req, res, next) => {
  try {
    const tables = await store.deleteTable(Number(req.params.id));
    if (!tables) {
      return res.status(404).json({ error: 'Table not found.' });
    }
    res.json({ tables });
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
      width: 360,
      margin: 2,
      color: {
        dark: '#141413',
        light: '#ffffff'
      }
    });

    res.json({ targetUrl, dataUrl });
  } catch {
    res.status(500).json({ error: 'Failed to generate QR code.' });
  }
});

// Online Payment Intent
app.post('/api/payments/create-intent', async (req, res) => {
  try {
    const catalog = await store.getCatalog();
    const { items, tableNumber, voucherCode } = req.body || {};
    const built = buildOrderLines(items, catalog.menu);
    if (built.error) {
      return res.status(400).json({ error: built.error });
    }

    const voucherApplied = applyVoucher(voucherCode, built.subtotalAmount, catalog.vouchers);
    if (voucherApplied.error) {
      return res.status(400).json({ error: voucherApplied.error });
    }

    const payableAmount = voucherApplied.finalAmount;
    const intentId = `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const upiId = catalog.cafe.upiId || 'kettli@okaxis';
    const payeeName = catalog.cafe.upiPayeeName || catalog.cafe.name || 'Kettli';
    const note = `Table ${tableNumber || 'Counter'} ${intentId}`;

    const upiUri =
      `upi://pay?pa=${encodeURIComponent(upiId)}` +
      `&pn=${encodeURIComponent(payeeName)}` +
      `&am=${payableAmount.toFixed(2)}` +
      `&cu=INR` +
      `&tn=${encodeURIComponent(note)}`;

    const qrDataUrl = await QRCode.toDataURL(upiUri, {
      width: 280,
      margin: 2,
      color: { dark: '#141413', light: '#ffffff' }
    });

    const intent = await store.createPaymentIntent({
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
    });

    res.status(201).json({
      intentId: intent.intentId,
      amount: intent.amount,
      subtotalAmount: intent.subtotalAmount,
      discountAmount: intent.discountAmount,
      voucherCode: intent.voucherCode,
      upiId,
      payeeName,
      upiUri,
      qrDataUrl
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not initialize online payment.' });
  }
});

app.post('/api/payments/verify', async (req, res, next) => {
  try {
    const { intentId, methodLabel, transactionRef } = req.body || {};
    const intent = await store.verifyPaymentIntent(intentId, {
      methodLabel: typeof methodLabel === 'string' && methodLabel.trim() ? methodLabel.trim() : 'UPI / Online',
      providerRef:
        typeof transactionRef === 'string' && transactionRef.trim()
          ? transactionRef.trim()
          : `TXN${Date.now().toString().slice(-8)}`
    });
    if (!intent) {
      return res.status(404).json({ error: 'Payment session not found.' });
    }
    res.json({ intent });
  } catch (err) {
    next(err);
  }
});

// Orders API
app.get('/api/orders', auth.requireAuth, auth.allowRoles('cook','admin','super_admin'), async (req, res, next) => {
  try {
    const orders = await store.listOrders({
      status: req.query.status,
      table: req.query.table
    });
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

app.get('/api/orders/:id', auth.requireAuth, auth.allowRoles('cook','admin','super_admin'), async (req, res, next) => {
  try {
    const order = await store.getOrder(req.params.id);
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
    const catalog = await store.getCatalog();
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

    const built = buildOrderLines(items, catalog.menu);
    if (built.error) {
      return res.status(400).json({ error: built.error });
    }

    const voucherApplied = applyVoucher(voucherCode, built.subtotalAmount, catalog.vouchers);
    if (voucherApplied.error) {
      return res.status(400).json({ error: voucherApplied.error });
    }

    const finalAmount = voucherApplied.finalAmount;

    let paymentStatus = 'cash_due';
    let paymentDetails = {
      method: 'cash',
      label: 'Cash at Counter',
      paidAt: null,
      intentId: null,
      transactionRef: null
    };

    if (paymentMethod === 'online') {
      const intent = paymentIntentId ? await store.getPaymentIntent(paymentIntentId) : null;
      if (!intent || intent.status !== 'paid') {
        return res.status(400).json({
          error: 'Online payment must be completed before sending the order to the kitchen.'
        });
      }
      if (intent.amount !== finalAmount) {
        return res.status(400).json({
          error: 'Order total changed after payment was created. Please retry payment.'
        });
      }
      if (intent.usedByOrderId) {
        return res.status(400).json({ error: 'This payment reference has already been used.' });
      }

      paymentStatus = 'paid';
      paymentDetails = {
        method: 'online',
        label: intent.methodLabel || 'UPI / Online',
        paidAt: intent.paidAt,
        intentId: intent.intentId,
        transactionRef: intent.providerRef
      };
    }

    const now = new Date().toISOString();
    const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();

    const order = await store.createOrder(
      {
        suffix,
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
      },
      paymentMethod === 'online' ? paymentIntentId : null
    );

    broadcastEvent('order_created', { order });
    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/orders/:id/status', auth.requireAuth, auth.allowRoles('cook','admin','super_admin'), async (req, res, next) => {
  try {
    const { status, note } = req.body || {};
    const validStatuses = ['pending', 'preparing', 'ready', 'served', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid order status.' });
    }

    const msg = typeof note === 'string' && note.trim() ? note.trim() : STATUS_MESSAGES[status];
    const order = await store.updateOrderStatus(req.params.id, status, msg);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    broadcastEvent('order_updated', { order });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/orders/:id/payment', auth.requireAuth, auth.allowRoles('admin','super_admin'), async (req, res, next) => {
  try {
    const { paymentStatus } = req.body || {};
    if (paymentStatus !== 'paid' && paymentStatus !== 'cash_due') {
      return res.status(400).json({ error: 'Invalid paymentStatus.' });
    }

    const order = await store.updateOrderPayment(req.params.id, paymentStatus);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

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
    const info = store.getBackendInfo();
    console.log(`Kettli server running at http://localhost:${PORT} (backend: ${info.backend})`);
  });
}

module.exports = app;
