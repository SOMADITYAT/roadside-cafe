const express = require('express');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const QRCode = require('qrcode');

const store = require('./data/store');
const {
  verifyPassword,
  signToken,
  setAuthCookie,
  clearAuthCookie,
  attachUser,
  requireRoleApi,
  requireRolePage
} = require('./lib/auth');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const IS_SERVERLESS = Boolean(process.env.VERCEL);

app.use(express.json({ limit: '1mb' }));
app.use(attachUser);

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

// Protected page routes (checked BEFORE express.static so *.html cannot bypass auth)
app.get('/login', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get(['/kitchen', '/kitchen.html'], requireRolePage('admin', 'super_admin'), (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'kitchen.html'));
});

app.get(['/admin', '/admin.html'], requireRolePage('admin', 'super_admin'), (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get(['/superadmin', '/superadmin.html'], requireRolePage('super_admin'), (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'superadmin.html'));
});

app.use(express.static(path.join(__dirname, 'public')));

// =========================================================================
// Authentication API
// =========================================================================
app.get('/api/auth/me', async (req, res) => {
  if (!req.user) {
    return res.json({ authenticated: false, user: null });
  }
  const dbUser = await store.getUserById(req.user.sub);
  if (!dbUser || !dbUser.active) {
    clearAuthCookie(req, res);
    return res.json({ authenticated: false, user: null });
  }
  res.json({
    authenticated: true,
    user: {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role: dbUser.role
    }
  });
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '');
    if (!cleanEmail || !cleanPassword) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await store.getUserByEmail(cleanEmail);
    if (!user || !verifyPassword(cleanPassword, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (!user.active) {
      return res.status(403).json({ error: 'This account has been deactivated by Super Admin.' });
    }

    const token = signToken(user);
    setAuthCookie(req, res, token);

    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/logout', (req, res) => {
  clearAuthCookie(req, res);
  res.json({ ok: true });
});

app.post('/api/auth/change-password', requireRoleApi('admin', 'super_admin'), async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const dbUser = await store.getUserById(req.user.sub);
    if (!dbUser || !verifyPassword(String(currentPassword || ''), dbUser.passwordHash)) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }
    await store.updateUser(dbUser.id, { password: String(newPassword) });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// Health & Public Storefront APIs
// =========================================================================
app.get('/api/health', async (_req, res) => {
  const storage = await store.getStorageInfo();
  res.json({ ok: true, storage });
});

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

app.get('/api/menu', async (_req, res, next) => {
  try {
    const snapshot = await store.getStoreSnapshot();
    const categories = [...new Set(snapshot.menu.map((item) => item.category))];
    res.json({
      cafe: snapshot.cafe,
      tables: snapshot.tables,
      tableStates: getTableStates(snapshot.tables, snapshot.orders),
      vouchers: (snapshot.vouchers || []).filter((v) => v.active),
      categories,
      menu: snapshot.menu
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/vouchers/validate', async (req, res, next) => {
  try {
    const snapshot = await store.getStoreSnapshot();
    const { code, items } = req.body || {};
    const built = buildOrderLines(items, snapshot.menu);
    if (built.error) {
      return res.status(400).json({ error: built.error });
    }
    const result = applyVoucher(code, built.subtotalAmount, snapshot.vouchers);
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
      color: { dark: '#1f1610', light: '#ffffff' }
    });

    res.json({ targetUrl, dataUrl });
  } catch {
    res.status(500).json({ error: 'Failed to generate QR code.' });
  }
});

app.post('/api/payments/create-intent', async (req, res) => {
  try {
    const snapshot = await store.getStoreSnapshot();
    const { items, tableNumber, voucherCode } = req.body || {};
    const built = buildOrderLines(items, snapshot.menu);
    if (built.error) {
      return res.status(400).json({ error: built.error });
    }

    const voucherApplied = applyVoucher(voucherCode, built.subtotalAmount, snapshot.vouchers);
    if (voucherApplied.error) {
      return res.status(400).json({ error: voucherApplied.error });
    }

    const payableAmount = voucherApplied.finalAmount;
    const intentId = `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const upiId = snapshot.cafe.upiId || 'tapribrew@upi';
    const payeeName = snapshot.cafe.upiPayeeName || snapshot.cafe.name || 'Roadside Cafe';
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

    await store.createPaymentIntent(intent);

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
    const { intentId, methodLabel, transactionRef } = req.body || {};
    const label = typeof methodLabel === 'string' && methodLabel.trim() ? methodLabel.trim() : 'UPI / Online';
    const ref =
      typeof transactionRef === 'string' && transactionRef.trim()
        ? transactionRef.trim()
        : `TXN${Date.now().toString().slice(-8)}`;

    const intent = await store.verifyPaymentIntent(intentId, { methodLabel: label, providerRef: ref });
    if (!intent) {
      return res.status(404).json({ error: 'Payment session not found.' });
    }
    res.json({ intent });
  } catch (err) {
    next(err);
  }
});

app.get('/api/orders/:id', async (req, res, next) => {
  try {
    const order = await store.getOrderById(req.params.id);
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
    const snapshot = await store.getStoreSnapshot();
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

    const built = buildOrderLines(items, snapshot.menu);
    if (built.error) {
      return res.status(400).json({ error: built.error });
    }

    const voucherApplied = applyVoucher(voucherCode, built.subtotalAmount, snapshot.vouchers);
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
      const intent = paymentIntentId ? await store.getPaymentIntent(paymentIntentId) : null;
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
    const orderNumber = await store.allocateOrderNumber();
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

    await store.createOrder(order, paymentMethod === 'online' ? paymentIntentId : null);
    broadcastEvent('order_created', { order });
    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// Protected Admin & Kitchen APIs (requireRoleApi('admin', 'super_admin'))
// =========================================================================
app.get('/api/network-info', requireRoleApi('admin', 'super_admin'), (req, res) => {
  const lanAddresses = getLanAddresses();
  const hostHeader = req.get('host') || `localhost:${PORT}`;
  const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  res.json({
    port: PORT,
    requestOrigin: `${protocol}://${hostHeader}`,
    lanAddresses
  });
});

app.patch('/api/cafe', requireRoleApi('admin', 'super_admin'), async (req, res, next) => {
  try {
    const cafe = await store.updateCafeSettings(req.body || {});
    broadcastEvent('menu_updated', { cafe });
    res.json({ cafe });
  } catch (err) {
    next(err);
  }
});

app.post('/api/menu', requireRoleApi('admin', 'super_admin'), async (req, res, next) => {
  try {
    const item = await store.addMenuItem(req.body || {});
    broadcastEvent('menu_updated', { item });
    res.status(201).json({ item });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/menu/:id', requireRoleApi('admin', 'super_admin'), async (req, res, next) => {
  try {
    const item = await store.updateMenuItem(req.params.id, req.body || {});
    if (!item) {
      return res.status(404).json({ error: 'Menu item not found.' });
    }
    broadcastEvent('menu_updated', { item });
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/menu/:id', requireRoleApi('admin', 'super_admin'), async (req, res, next) => {
  try {
    const deleted = await store.deleteMenuItem(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Menu item not found.' });
    }
    broadcastEvent('menu_updated', { deletedId: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

app.post('/api/tables', requireRoleApi('admin', 'super_admin'), async (req, res, next) => {
  try {
    const result = await store.addTable(req.body || {});
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/tables/:id', requireRoleApi('admin', 'super_admin'), async (req, res, next) => {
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

app.get('/api/orders', requireRoleApi('admin', 'super_admin'), async (req, res, next) => {
  try {
    const orders = await store.listOrders({ status: req.query.status, table: req.query.table });
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/orders/:id/status', requireRoleApi('admin', 'super_admin'), async (req, res, next) => {
  try {
    const { status, note } = req.body || {};
    const validStatuses = ['pending', 'preparing', 'ready', 'served', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid order status.' });
    }
    const order = await store.updateOrderStatus(req.params.id, {
      status,
      note: typeof note === 'string' && note.trim() ? note.trim() : STATUS_MESSAGES[status]
    });
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    broadcastEvent('order_updated', { order });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/orders/:id/payment', requireRoleApi('admin', 'super_admin'), async (req, res, next) => {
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

// =========================================================================
// Super Admin Only APIs (requireRoleApi('super_admin'))
// =========================================================================
app.get('/api/superadmin/overview', requireRoleApi('super_admin'), async (_req, res, next) => {
  try {
    const overview = await store.getSuperAdminOverview();
    res.json(overview);
  } catch (err) {
    next(err);
  }
});

app.get('/api/superadmin/users', requireRoleApi('super_admin'), async (_req, res, next) => {
  try {
    const users = await store.listUsers();
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

app.post('/api/superadmin/users', requireRoleApi('super_admin'), async (req, res) => {
  try {
    const user = await store.createUser(req.body || {});
    res.status(201).json({ user });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/superadmin/users/:id', requireRoleApi('super_admin'), async (req, res) => {
  try {
    if (req.params.id === req.user.sub && req.body && req.body.active === false) {
      return res.status(400).json({ error: 'You cannot deactivate your own active Super Admin account.' });
    }
    const user = await store.updateUser(req.params.id, req.body || {});
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json({ user });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/superadmin/users/:id', requireRoleApi('super_admin'), async (req, res, next) => {
  try {
    if (req.params.id === req.user.sub) {
      return res.status(400).json({ error: 'You cannot delete your own account while signed in.' });
    }
    const ok = await store.deleteUser(req.params.id);
    if (!ok) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

app.post('/api/vouchers', requireRoleApi('super_admin'), async (req, res) => {
  try {
    const voucher = await store.addVoucher(req.body || {});
    broadcastEvent('menu_updated', { voucher });
    res.status(201).json({ voucher });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/vouchers/:code', requireRoleApi('super_admin'), async (req, res, next) => {
  try {
    const voucher = await store.toggleVoucher(req.params.code, req.body?.active);
    if (!voucher) {
      return res.status(404).json({ error: 'Voucher not found.' });
    }
    broadcastEvent('menu_updated', { voucher });
    res.json({ voucher });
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
