const fs = require('fs');
const os = require('os');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const DB_PATH = process.env.VERCEL
  ? path.join(os.tmpdir(), 'kettli-cafe-db.json')
  : path.join(__dirname, 'db.json');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim();
const SUPABASE_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  ''
).trim();
const SUPABASE_ANON_KEY = (process.env.SUPABASE_ANON_KEY || '').trim();

const supabase =
  SUPABASE_URL && SUPABASE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false }
      })
    : null;

const DEFAULT_DATA = {
  cafe: {
    name: 'Kettli',
    tagline: 'Craft Chai & Street Kitchen',
    upiId: 'kettli@okaxis',
    upiPayeeName: 'Kettli Craft Kitchen',
    currency: 'INR'
  },
  nextOrderNumber: 101,
  tables: [
    { id: 1, label: 'Table 01', area: 'Patio Shade', seats: 2 },
    { id: 2, label: 'Table 02', area: 'Patio Shade', seats: 4 },
    { id: 3, label: 'Table 03', area: 'Courtyard', seats: 4 },
    { id: 4, label: 'Table 04', area: 'Courtyard', seats: 4 },
    { id: 5, label: 'Table 05', area: 'Window Counter', seats: 2 },
    { id: 6, label: 'Table 06', area: 'Window Counter', seats: 6 }
  ],
  menu: [
    {
      id: 'masala-chai',
      name: 'Kulhad Masala Chai',
      category: 'Chai & Brews',
      price: 25,
      prepMinutes: 4,
      veg: true,
      popular: true,
      available: true,
      description: 'Slow-simmered Assam tea with crushed ginger and green cardamom in clay kulhad.'
    },
    {
      id: 'adrak-chai',
      name: 'Adrak Elaichi Cutting',
      category: 'Chai & Brews',
      price: 20,
      prepMinutes: 4,
      veg: true,
      popular: false,
      available: true,
      description: 'Strong half-glass kadak chai brewed with fresh root ginger.'
    },
    {
      id: 'cold-coffee',
      name: 'House Cold Coffee',
      category: 'Chai & Brews',
      price: 70,
      prepMinutes: 5,
      veg: true,
      popular: true,
      available: true,
      description: 'Chilled espresso blend whipped with whole milk and raw cane sugar.'
    },
    {
      id: 'nimbu-soda',
      name: 'Black Salt Lime Fizz',
      category: 'Coolers',
      price: 40,
      prepMinutes: 3,
      veg: true,
      popular: false,
      available: true,
      description: 'Fresh pressed lime, roasted cumin, and kala namak over soda.'
    },
    {
      id: 'bun-maska',
      name: 'Charcoal Bun Maska',
      category: 'Small Plates',
      price: 40,
      prepMinutes: 4,
      veg: true,
      popular: true,
      available: true,
      description: 'Warm brioche bun griddled crisp with salted white butter.'
    },
    {
      id: 'vada-pav',
      name: 'Bombay Vada Pav',
      category: 'Small Plates',
      price: 35,
      prepMinutes: 5,
      veg: true,
      popular: true,
      available: true,
      description: 'Spiced potato fritter in soft ladi pav with dry garlic thecha.'
    },
    {
      id: 'samosa-plate',
      name: 'Crisp Punjabi Samosa (2 pcs)',
      category: 'Small Plates',
      price: 40,
      prepMinutes: 5,
      veg: true,
      popular: false,
      available: true,
      description: 'Flaky pastry filled with spiced potatoes, served with mint & tamarind chutneys.'
    },
    {
      id: 'masala-maggi',
      name: 'Street Masala Maggi',
      category: 'Hot Bowls & Toast',
      price: 60,
      prepMinutes: 7,
      veg: true,
      popular: true,
      available: true,
      description: 'Wok-tossed noodles with onions, green chillies, and house masala.'
    },
    {
      id: 'cheese-maggi',
      name: 'Aged Cheddar Maggi',
      category: 'Hot Bowls & Toast',
      price: 85,
      prepMinutes: 8,
      veg: true,
      popular: false,
      available: true,
      description: 'Classic street Maggi finished with melted cheddar and black pepper.'
    },
    {
      id: 'bombay-sandwich',
      name: 'Triple-Decker Club Grill',
      category: 'Hot Bowls & Toast',
      price: 80,
      prepMinutes: 8,
      veg: true,
      popular: true,
      available: true,
      description: 'Toasted sourdough layers with spiced potato, cucumber, mint chutney & cheese.'
    },
    {
      id: 'peri-peri-fries',
      name: 'Hand-Cut Peri Fries',
      category: 'Hot Bowls & Toast',
      price: 90,
      prepMinutes: 7,
      veg: true,
      popular: false,
      available: true,
      description: 'Twice-fried potato batons dusted with smoked chilli & garlic aioli.'
    },
    {
      id: 'brownie-icecream',
      name: 'Dark Chocolate Brownie',
      category: 'Desserts',
      price: 95,
      prepMinutes: 5,
      veg: true,
      popular: false,
      available: true,
      description: 'Warm 70% dark chocolate walnut brownie with vanilla bean scoop.'
    }
  ],
  vouchers: [
    {
      code: 'WELCOME15',
      title: 'First Table Order',
      description: 'Flat ₹15 off on orders of ₹50 or more',
      type: 'flat',
      value: 15,
      minOrder: 50,
      maxDiscount: 15,
      active: true,
      badge: 'FLAT ₹15'
    },
    {
      code: 'CHAI20',
      title: 'Chai & Bites Pair',
      description: '20% off (up to ₹40) on orders of ₹80+',
      type: 'percent',
      value: 20,
      minOrder: 80,
      maxDiscount: 40,
      active: true,
      badge: '20% OFF'
    },
    {
      code: 'KETTLI50',
      title: 'Table Feast Credit',
      description: 'Flat ₹50 off on orders of ₹199 or more',
      type: 'flat',
      value: 50,
      minOrder: 199,
      maxDiscount: 50,
      active: true,
      badge: 'SAVE ₹50'
    }
  ],
  orders: [],
  paymentIntents: {}
};

// Local JSON helpers
function readLocalDb() {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DATA, null, 2), 'utf8');
  }
  const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  return {
    cafe: parsed.cafe || DEFAULT_DATA.cafe,
    nextOrderNumber: parsed.nextOrderNumber || 101,
    tables: parsed.tables || DEFAULT_DATA.tables,
    menu: parsed.menu || DEFAULT_DATA.menu,
    vouchers: parsed.vouchers || DEFAULT_DATA.vouchers,
    orders: parsed.orders || [],
    paymentIntents: parsed.paymentIntents || {}
  };
}

function writeLocalDb(data) {
  const tempPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_PATH);
}

// Supabase row mappers
function mapMenuRow(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    price: row.price,
    prepMinutes: row.prep_minutes,
    veg: row.veg,
    popular: row.popular,
    available: row.available,
    description: row.description
  };
}

function mapVoucherRow(row) {
  return {
    code: row.code,
    title: row.title,
    description: row.description,
    type: row.type,
    value: row.value,
    minOrder: row.min_order,
    maxDiscount: row.max_discount,
    active: row.active,
    badge: row.badge
  };
}

function mapOrderRow(row) {
  return {
    id: row.id,
    orderNumber: row.order_number,
    tableNumber: row.table_number,
    customerName: row.customer_name || '',
    customerPhone: row.customer_phone || '',
    notes: row.notes || '',
    items: row.items || [],
    subtotalAmount: row.subtotal_amount,
    discountAmount: row.discount_amount || 0,
    voucherCode: row.voucher_code || null,
    totalAmount: row.total_amount,
    estimatedMinutes: row.estimated_minutes,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    paymentDetails: row.payment_details || {},
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    statusHistory: row.status_history || []
  };
}

function mapIntentRow(row) {
  return {
    intentId: row.intent_id,
    amount: row.amount,
    subtotalAmount: row.subtotal_amount,
    discountAmount: row.discount_amount || 0,
    voucherCode: row.voucher_code || null,
    tableNumber: row.table_number,
    status: row.status,
    upiUri: row.upi_uri,
    methodLabel: row.method_label || null,
    providerRef: row.provider_ref || null,
    usedByOrderId: row.used_by_order_id || null,
    createdAt: row.created_at,
    paidAt: row.paid_at || null
  };
}

function getBackendInfo() {
  return {
    backend: supabase ? 'supabase' : 'local',
    supabaseConfigured: Boolean(supabase),
    supabaseUrl: supabase ? SUPABASE_URL : '',
    supabaseAnonKey: supabase && SUPABASE_ANON_KEY ? SUPABASE_ANON_KEY : ''
  };
}

async function getCatalog() {
  if (!supabase) {
    const db = readLocalDb();
    return {
      cafe: db.cafe,
      tables: db.tables,
      menu: db.menu,
      vouchers: db.vouchers,
      orders: db.orders
    };
  }

  const [cafeRes, tablesRes, menuRes, vouchersRes, ordersRes] = await Promise.all([
    supabase.from('cafe_settings').select('*').eq('id', 1).maybeSingle(),
    supabase.from('cafe_tables').select('*').eq('active', true).order('id', { ascending: true }),
    supabase.from('menu_items').select('*').order('sort_order', { ascending: true }),
    supabase.from('vouchers').select('*').eq('active', true),
    supabase
      .from('orders')
      .select('id, order_number, table_number, status')
      .in('status', ['pending', 'preparing', 'ready'])
  ]);

  if (cafeRes.error) throw cafeRes.error;
  if (tablesRes.error) throw tablesRes.error;
  if (menuRes.error) throw menuRes.error;
  if (vouchersRes.error) throw vouchersRes.error;
  if (ordersRes.error) throw ordersRes.error;

  const cafe = cafeRes.data
    ? {
        name: cafeRes.data.name,
        tagline: cafeRes.data.tagline,
        upiId: cafeRes.data.upi_id,
        upiPayeeName: cafeRes.data.upi_payee_name,
        currency: cafeRes.data.currency
      }
    : DEFAULT_DATA.cafe;

  return {
    cafe,
    tables: (tablesRes.data || []).map((t) => ({
      id: t.id,
      label: t.label,
      area: t.area,
      seats: t.seats || 4
    })),
    menu: (menuRes.data || []).map(mapMenuRow),
    vouchers: (vouchersRes.data || []).map(mapVoucherRow),
    orders: (ordersRes.data || []).map((o) => ({
      id: o.id,
      orderNumber: o.order_number,
      tableNumber: o.table_number,
      status: o.status
    }))
  };
}

async function updateCafe(patch) {
  if (!supabase) {
    const db = readLocalDb();
    Object.assign(db.cafe, patch);
    writeLocalDb(db);
    return db.cafe;
  }

  const payload = { updated_at: new Date().toISOString() };
  if (patch.name !== undefined) payload.name = patch.name;
  if (patch.tagline !== undefined) payload.tagline = patch.tagline;
  if (patch.upiId !== undefined) payload.upi_id = patch.upiId;
  if (patch.upiPayeeName !== undefined) payload.upi_payee_name = patch.upiPayeeName;

  const { data, error } = await supabase
    .from('cafe_settings')
    .update(payload)
    .eq('id', 1)
    .select('*')
    .single();
  if (error) throw error;
  return {
    name: data.name,
    tagline: data.tagline,
    upiId: data.upi_id,
    upiPayeeName: data.upi_payee_name,
    currency: data.currency
  };
}

async function updateMenuItem(id, patch) {
  if (!supabase) {
    const db = readLocalDb();
    const item = db.menu.find((m) => m.id === id);
    if (!item) return null;
    if (typeof patch.available === 'boolean') item.available = patch.available;
    if (typeof patch.price === 'number') item.price = patch.price;
    writeLocalDb(db);
    return item;
  }

  const payload = {};
  if (typeof patch.available === 'boolean') payload.available = patch.available;
  if (typeof patch.price === 'number') payload.price = patch.price;

  const { data, error } = await supabase
    .from('menu_items')
    .update(payload)
    .eq('id', id)
    .select('*')
    .maybeSingle();
  if (error) throw error;
  return data ? mapMenuRow(data) : null;
}

async function addTable({ label, area, seats }) {
  if (!supabase) {
    const db = readLocalDb();
    const maxId = db.tables.reduce((max, t) => Math.max(max, Number(t.id) || 0), 0);
    const newId = maxId + 1;
    const padded = String(newId).padStart(2, '0');
    const table = {
      id: newId,
      label: label || `Table ${padded}`,
      area: area || 'Main Floor',
      seats: Number(seats) || 4
    };
    db.tables.push(table);
    writeLocalDb(db);
    return { table, tables: db.tables };
  }

  const { data: existing, error: listErr } = await supabase
    .from('cafe_tables')
    .select('id')
    .order('id', { ascending: false })
    .limit(1);
  if (listErr) throw listErr;
  const newId = ((existing && existing[0]?.id) || 0) + 1;
  const padded = String(newId).padStart(2, '0');

  const { data: inserted, error: insErr } = await supabase
    .from('cafe_tables')
    .insert({
      id: newId,
      label: label || `Table ${padded}`,
      area: area || 'Main Floor',
      seats: Number(seats) || 4,
      active: true
    })
    .select('*')
    .single();
  if (insErr) throw insErr;

  const { data: allTables, error: allErr } = await supabase
    .from('cafe_tables')
    .select('*')
    .eq('active', true)
    .order('id', { ascending: true });
  if (allErr) throw allErr;

  return {
    table: { id: inserted.id, label: inserted.label, area: inserted.area, seats: inserted.seats },
    tables: allTables.map((t) => ({ id: t.id, label: t.label, area: t.area, seats: t.seats }))
  };
}

async function deleteTable(id) {
  if (!supabase) {
    const db = readLocalDb();
    const before = db.tables.length;
    db.tables = db.tables.filter((t) => Number(t.id) !== Number(id));
    if (db.tables.length === before) return null;
    writeLocalDb(db);
    return db.tables;
  }

  const { error: delErr } = await supabase.from('cafe_tables').delete().eq('id', Number(id));
  if (delErr) throw delErr;
  const { data: allTables, error: allErr } = await supabase
    .from('cafe_tables')
    .select('*')
    .eq('active', true)
    .order('id', { ascending: true });
  if (allErr) throw allErr;
  return allTables.map((t) => ({ id: t.id, label: t.label, area: t.area, seats: t.seats }));
}

async function createPaymentIntent(intent) {
  if (!supabase) {
    const db = readLocalDb();
    db.paymentIntents[intent.intentId] = intent;
    writeLocalDb(db);
    return intent;
  }

  const { data, error } = await supabase
    .from('payment_intents')
    .insert({
      intent_id: intent.intentId,
      amount: intent.amount,
      subtotal_amount: intent.subtotalAmount,
      discount_amount: intent.discountAmount || 0,
      voucher_code: intent.voucherCode || null,
      table_number: intent.tableNumber,
      status: 'pending',
      upi_uri: intent.upiUri,
      created_at: intent.createdAt
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapIntentRow(data);
}

async function getPaymentIntent(intentId) {
  if (!supabase) {
    const db = readLocalDb();
    return db.paymentIntents[intentId] || null;
  }

  const { data, error } = await supabase
    .from('payment_intents')
    .select('*')
    .eq('intent_id', intentId)
    .maybeSingle();
  if (error) throw error;
  return data ? mapIntentRow(data) : null;
}

async function verifyPaymentIntent(intentId, { methodLabel, providerRef }) {
  if (!supabase) {
    const db = readLocalDb();
    const intent = db.paymentIntents[intentId];
    if (!intent) return null;
    if (intent.status === 'paid') return intent;
    intent.status = 'paid';
    intent.paidAt = new Date().toISOString();
    intent.methodLabel = methodLabel;
    intent.providerRef = providerRef;
    writeLocalDb(db);
    return intent;
  }

  const existing = await getPaymentIntent(intentId);
  if (!existing) return null;
  if (existing.status === 'paid') return existing;

  const { data, error } = await supabase
    .from('payment_intents')
    .update({
      status: 'paid',
      paid_at: new Date().toISOString(),
      method_label: methodLabel,
      provider_ref: providerRef
    })
    .eq('intent_id', intentId)
    .select('*')
    .single();
  if (error) throw error;
  return mapIntentRow(data);
}

async function listOrders({ status, table } = {}) {
  if (!supabase) {
    const db = readLocalDb();
    let orders = [...db.orders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    if (status) {
      const allowed = String(status).split(',');
      orders = orders.filter((o) => allowed.includes(o.status));
    }
    if (table) {
      orders = orders.filter((o) => String(o.tableNumber) === String(table));
    }
    return orders;
  }

  let query = supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(100);
  if (status) {
    query = query.in('status', String(status).split(','));
  }
  if (table) {
    query = query.eq('table_number', String(table));
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map(mapOrderRow);
}

async function getOrder(id) {
  if (!supabase) {
    const db = readLocalDb();
    return db.orders.find((o) => o.id === id) || null;
  }

  const { data, error } = await supabase.from('orders').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? mapOrderRow(data) : null;
}

async function createOrder(orderData, paymentIntentId) {
  if (!supabase) {
    const db = readLocalDb();
    const orderNumber = db.nextOrderNumber++;
    const order = {
      ...orderData,
      id: `ORD-${orderNumber}-${orderData.suffix}`,
      orderNumber
    };
    delete order.suffix;
    if (paymentIntentId && db.paymentIntents[paymentIntentId]) {
      db.paymentIntents[paymentIntentId].usedByOrderId = order.id;
    }
    db.orders.push(order);
    writeLocalDb(db);
    return order;
  }

  const tempId = `ORD-${Date.now().toString().slice(-5)}-${orderData.suffix}`;
  const { data, error } = await supabase
    .from('orders')
    .insert({
      id: tempId,
      table_number: orderData.tableNumber,
      customer_name: orderData.customerName,
      customer_phone: orderData.customerPhone,
      notes: orderData.notes,
      items: orderData.items,
      subtotal_amount: orderData.subtotalAmount,
      discount_amount: orderData.discountAmount,
      voucher_code: orderData.voucherCode,
      total_amount: orderData.totalAmount,
      estimated_minutes: orderData.estimatedMinutes,
      payment_method: orderData.paymentMethod,
      payment_status: orderData.paymentStatus,
      payment_details: orderData.paymentDetails,
      status: orderData.status,
      status_history: orderData.statusHistory,
      created_at: orderData.createdAt,
      updated_at: orderData.updatedAt
    })
    .select('*')
    .single();
  if (error) throw error;

  if (paymentIntentId) {
    await supabase
      .from('payment_intents')
      .update({ used_by_order_id: data.id })
      .eq('intent_id', paymentIntentId);
  }

  return mapOrderRow(data);
}

async function updateOrderStatus(id, status, message) {
  const now = new Date().toISOString();
  if (!supabase) {
    const db = readLocalDb();
    const order = db.orders.find((o) => o.id === id);
    if (!order) return null;
    if (order.status === status) return order;
    order.status = status;
    order.updatedAt = now;
    order.statusHistory.push({ status, at: now, message });
    writeLocalDb(db);
    return order;
  }

  const current = await getOrder(id);
  if (!current) return null;
  if (current.status === status) return current;

  const nextHistory = [...(current.statusHistory || []), { status, at: now, message }];
  const { data, error } = await supabase
    .from('orders')
    .update({ status, updated_at: now, status_history: nextHistory })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return mapOrderRow(data);
}

async function updateOrderPayment(id, paymentStatus) {
  const now = new Date().toISOString();
  if (!supabase) {
    const db = readLocalDb();
    const order = db.orders.find((o) => o.id === id);
    if (!order) return null;
    order.paymentStatus = paymentStatus;
    order.updatedAt = now;
    if (paymentStatus === 'paid') {
      order.paymentDetails.paidAt = now;
      if (order.paymentMethod === 'cash') order.paymentDetails.label = 'Cash (Collected)';
    } else {
      order.paymentDetails.paidAt = null;
    }
    writeLocalDb(db);
    return order;
  }

  const current = await getOrder(id);
  if (!current) return null;

  const details = { ...(current.paymentDetails || {}) };
  if (paymentStatus === 'paid') {
    details.paidAt = now;
    if (current.paymentMethod === 'cash') details.label = 'Cash (Collected)';
  } else {
    details.paidAt = null;
  }

  const { data, error } = await supabase
    .from('orders')
    .update({ payment_status: paymentStatus, payment_details: details, updated_at: now })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return mapOrderRow(data);
}

module.exports = {
  getBackendInfo,
  getCatalog,
  updateCafe,
  updateMenuItem,
  addTable,
  deleteTable,
  createPaymentIntent,
  getPaymentIntent,
  verifyPaymentIntent,
  listOrders,
  getOrder,
  createOrder,
  updateOrderStatus,
  updateOrderPayment
};
