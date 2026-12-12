const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { MongoClient } = require('mongodb');
const { hashPassword } = require('../lib/auth');

const DB_PATH = process.env.VERCEL
  ? path.join(os.tmpdir(), 'roadside-cafe-db.json')
  : path.join(__dirname, 'db.json');

const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const KV_KEY = 'roadside_cafe_db_v2';

const MONGODB_URI = (process.env.MONGODB_URI || '').trim();
const MONGODB_DB_NAME = (process.env.MONGODB_DB_NAME || 'roadside_cafe').trim();

const DEFAULT_DATA = {
  cafe: {
    id: 'default',
    name: 'Tapri & Brew Cafe',
    tagline: 'Freshly brewed chai, hot snacks & quick bites',
    upiId: 'tapribrew@upi',
    upiPayeeName: 'Tapri & Brew Cafe',
    currency: 'INR'
  },
  nextOrderNumber: 101,
  tables: [
    { id: 1, label: 'Table 1', area: 'Roadside Shade' },
    { id: 2, label: 'Table 2', area: 'Roadside Shade' },
    { id: 3, label: 'Table 3', area: 'Garden Corner' },
    { id: 4, label: 'Table 4', area: 'Garden Corner' },
    { id: 5, label: 'Table 5', area: 'Window Bar' },
    { id: 6, label: 'Table 6', area: 'Window Bar' }
  ],
  menu: [
    {
      id: 'masala-chai',
      name: 'Kulhad Masala Chai',
      category: 'Chai & Coffee',
      price: 25,
      prepMinutes: 4,
      veg: true,
      popular: true,
      available: true,
      description: 'Slow-brewed ginger, cardamom & tea served piping hot in a clay kulhad.'
    },
    {
      id: 'adrak-chai',
      name: 'Adrak Elaichi Chai',
      category: 'Chai & Coffee',
      price: 20,
      prepMinutes: 4,
      veg: true,
      popular: false,
      available: true,
      description: 'Strong cutting chai infused with fresh crushed ginger and green cardamom.'
    },
    {
      id: 'cold-coffee',
      name: 'Thick Cold Coffee',
      category: 'Chai & Coffee',
      price: 70,
      prepMinutes: 5,
      veg: true,
      popular: true,
      available: true,
      description: 'Chilled espresso blend with creamy milk, ice cream scoop & cocoa dust.'
    },
    {
      id: 'nimbu-soda',
      name: 'Masala Nimbu Soda',
      category: 'Coolers',
      price: 40,
      prepMinutes: 3,
      veg: true,
      popular: false,
      available: true,
      description: 'Fresh lime juice, roasted jeera, black salt & chilled fizz.'
    },
    {
      id: 'bun-maska',
      name: 'Toasted Bun Maska',
      category: 'Quick Bites',
      price: 40,
      prepMinutes: 4,
      veg: true,
      popular: true,
      available: true,
      description: 'Soft sweet bun pan-toasted golden with generous Amul butter.'
    },
    {
      id: 'vada-pav',
      name: 'Mumbai Vada Pav',
      category: 'Quick Bites',
      price: 35,
      prepMinutes: 5,
      veg: true,
      popular: true,
      available: true,
      description: 'Crispy spiced batata vada with dry garlic chutney & fried green chilli.'
    },
    {
      id: 'samosa-plate',
      name: 'Punjabi Samosa (2 pcs)',
      category: 'Quick Bites',
      price: 40,
      prepMinutes: 5,
      veg: true,
      popular: false,
      available: true,
      description: 'Flaky golden samosas served with mint-coriander & sweet tamarind chutneys.'
    },
    {
      id: 'masala-maggi',
      name: 'Street Style Masala Maggi',
      category: 'Hot Bowls & Toast',
      price: 60,
      prepMinutes: 7,
      veg: true,
      popular: true,
      available: true,
      description: 'Hot soupy Maggi tossed with onions, capsicum, peas & extra masala.'
    },
    {
      id: 'cheese-maggi',
      name: 'Double Cheese Maggi',
      category: 'Hot Bowls & Toast',
      price: 85,
      prepMinutes: 8,
      veg: true,
      popular: false,
      available: true,
      description: 'Classic street Maggi loaded with melted cheddar & mozzarella.'
    },
    {
      id: 'bombay-sandwich',
      name: 'Bombay Grilled Sandwich',
      category: 'Hot Bowls & Toast',
      price: 80,
      prepMinutes: 8,
      veg: true,
      popular: true,
      available: true,
      description: 'Triple-layer grilled sandwich with spiced potato, veggies, chutney & cheese.'
    },
    {
      id: 'peri-peri-fries',
      name: 'Peri-Peri Crispy Fries',
      category: 'Hot Bowls & Toast',
      price: 90,
      prepMinutes: 7,
      veg: true,
      popular: false,
      available: true,
      description: 'Golden potato fries dusted with tangy peri-peri spice & mayo dip.'
    },
    {
      id: 'brownie-icecream',
      name: 'Warm Chocolate Brownie',
      category: 'Desserts',
      price: 95,
      prepMinutes: 5,
      veg: true,
      popular: false,
      available: true,
      description: 'Gooey walnut chocolate brownie served warm with vanilla ice cream.'
    }
  ],
  vouchers: [
    {
      code: 'WELCOME15',
      title: 'First Scan Treat',
      description: 'Flat ₹15 OFF on orders ₹50 or above',
      type: 'flat',
      value: 15,
      minOrder: 50,
      maxDiscount: 15,
      active: true,
      badge: 'POPULAR'
    },
    {
      code: 'CHAI20',
      title: 'Chai & Snacks Special',
      description: '20% OFF (up to ₹40) on orders ₹80+',
      type: 'percent',
      value: 20,
      minOrder: 80,
      maxDiscount: 40,
      active: true,
      badge: '20% OFF'
    },
    {
      code: 'TAPRI50',
      title: 'Cafe Feast Saver',
      description: 'Flat ₹50 OFF on orders ₹199 or above',
      type: 'flat',
      value: 50,
      minOrder: 199,
      maxDiscount: 50,
      active: true,
      badge: 'BEST VALUE'
    }
  ],
  orders: [],
  paymentIntents: {}
};

function buildDefaultUsers() {
  const now = new Date().toISOString();
  const superEmail = (process.env.SUPERADMIN_EMAIL || 'superadmin@tapribrew.in').trim().toLowerCase();
  const superPass = process.env.SUPERADMIN_PASSWORD || 'SuperAdmin@123';
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@tapribrew.in').trim().toLowerCase();
  const adminPass = process.env.ADMIN_PASSWORD || 'Admin@123';

  return [
    {
      id: 'usr-superadmin',
      name: 'Super Admin',
      email: superEmail,
      passwordHash: hashPassword(superPass),
      role: 'super_admin',
      active: true,
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'usr-admin',
      name: 'Cafe Manager',
      email: adminEmail,
      passwordHash: hashPassword(adminPass),
      role: 'admin',
      active: true,
      createdAt: now,
      updatedAt: now
    }
  ];
}

function stripMongoId(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return rest;
}

function sanitizeUser(user) {
  if (!user) return null;
  const { _id, passwordHash, ...safe } = user;
  return safe;
}

// =========================================================================
// MongoDB Atlas Backend
// =========================================================================
let mongoInitPromise = null;

async function getMongoDb() {
  if (!MONGODB_URI) return null;

  if (!global.__rcMongoClientPromise) {
    // Vercel serverless best practices: small per-instance pool + idle pruning
    const client = new MongoClient(MONGODB_URI, {
      maxPoolSize: 5,
      minPoolSize: 0,
      maxIdleTimeMS: 15000,
      connectTimeoutMS: 5000,
      socketTimeoutMS: 30000,
      serverSelectionTimeoutMS: 8000
    });
    global.__rcMongoClientPromise = client.connect();
  }

  const client = await global.__rcMongoClientPromise;
  const db = client.db(MONGODB_DB_NAME);

  if (!mongoInitPromise) {
    mongoInitPromise = seedMongoIfNeeded(db).catch((err) => {
      mongoInitPromise = null;
      throw err;
    });
  }
  await mongoInitPromise;
  return db;
}

async function seedMongoIfNeeded(db) {
  const usersCol = db.collection('users');
  const cafesCol = db.collection('cafes');
  const tablesCol = db.collection('tables');
  const menuCol = db.collection('menu_items');
  const vouchersCol = db.collection('vouchers');
  const ordersCol = db.collection('orders');
  const intentsCol = db.collection('payment_intents');
  const countersCol = db.collection('counters');

  await Promise.all([
    usersCol.createIndex({ email: 1 }, { unique: true }),
    usersCol.createIndex({ id: 1 }, { unique: true }),
    cafesCol.createIndex({ id: 1 }, { unique: true }),
    tablesCol.createIndex({ id: 1 }, { unique: true }),
    menuCol.createIndex({ id: 1 }, { unique: true }),
    vouchersCol.createIndex({ code: 1 }, { unique: true }),
    ordersCol.createIndex({ id: 1 }, { unique: true }),
    ordersCol.createIndex({ createdAt: -1 }),
    intentsCol.createIndex({ intentId: 1 }, { unique: true })
  ]);

  if ((await usersCol.countDocuments()) === 0) {
    await usersCol.insertMany(buildDefaultUsers());
  }
  if ((await cafesCol.countDocuments()) === 0) {
    await cafesCol.insertOne({ ...DEFAULT_DATA.cafe, updatedAt: new Date().toISOString() });
  }
  if ((await tablesCol.countDocuments()) === 0) {
    await tablesCol.insertMany(DEFAULT_DATA.tables.map((t) => ({ ...t })));
  }
  if ((await menuCol.countDocuments()) === 0) {
    await menuCol.insertMany(DEFAULT_DATA.menu.map((m) => ({ ...m })));
  }
  if ((await vouchersCol.countDocuments()) === 0) {
    await vouchersCol.insertMany(DEFAULT_DATA.vouchers.map((v) => ({ ...v })));
  }
  if ((await countersCol.countDocuments({ _id: 'orderNumber' })) === 0) {
    await countersCol.insertOne({ _id: 'orderNumber', seq: DEFAULT_DATA.nextOrderNumber });
  }
}

// =========================================================================
// Local JSON / KV Fallback Backend (when MONGODB_URI is not set)
// =========================================================================
function normalizeLocalDb(parsed) {
  const data = parsed || JSON.parse(JSON.stringify(DEFAULT_DATA));
  if (!data.paymentIntents) data.paymentIntents = {};
  if (!data.orders) data.orders = [];
  if (!data.tables) data.tables = JSON.parse(JSON.stringify(DEFAULT_DATA.tables));
  if (!data.menu) data.menu = JSON.parse(JSON.stringify(DEFAULT_DATA.menu));
  if (!data.vouchers) data.vouchers = JSON.parse(JSON.stringify(DEFAULT_DATA.vouchers));
  if (!data.cafe) data.cafe = JSON.parse(JSON.stringify(DEFAULT_DATA.cafe));
  if (!data.nextOrderNumber) data.nextOrderNumber = 101;
  if (!Array.isArray(data.users) || data.users.length === 0) {
    data.users = buildDefaultUsers();
  }
  return data;
}

async function kvRequest(commandArgs) {
  const res = await fetch(KV_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KV_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commandArgs)
  });
  if (!res.ok) {
    throw new Error(`KV store request failed (${res.status})`);
  }
  return res.json();
}

async function readLocalDb() {
  if (KV_URL && KV_TOKEN) {
    const out = await kvRequest(['GET', KV_KEY]);
    if (!out || !out.result) {
      const fresh = normalizeLocalDb(null);
      await writeLocalDb(fresh);
      return fresh;
    }
    return normalizeLocalDb(JSON.parse(out.result));
  }

  if (!fs.existsSync(DB_PATH)) {
    const fresh = normalizeLocalDb(null);
    fs.writeFileSync(DB_PATH, JSON.stringify(fresh, null, 2), 'utf8');
    return fresh;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  return normalizeLocalDb(JSON.parse(raw));
}

async function writeLocalDb(data) {
  if (KV_URL && KV_TOKEN) {
    await kvRequest(['SET', KV_KEY, JSON.stringify(data)]);
    return;
  }
  const tempPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_PATH);
}

// =========================================================================
// Unified Store Operations
// =========================================================================
async function getStorageInfo() {
  if (MONGODB_URI) {
    try {
      const db = await getMongoDb();
      await db.command({ ping: 1 });
      return { mode: 'mongodb_atlas', connected: true, database: MONGODB_DB_NAME };
    } catch (err) {
      return { mode: 'mongodb_atlas', connected: false, database: MONGODB_DB_NAME, error: err.message };
    }
  }
  if (KV_URL && KV_TOKEN) {
    return { mode: 'kv', connected: true, database: 'upstash_kv' };
  }
  return { mode: 'local_file', connected: true, database: path.basename(DB_PATH) };
}

async function getStoreSnapshot() {
  const db = await getMongoDb();
  if (db) {
    const [cafeDoc, tables, menu, vouchers, orders] = await Promise.all([
      db.collection('cafes').findOne({ id: 'default' }),
      db.collection('tables').find({}).sort({ id: 1 }).toArray(),
      db.collection('menu_items').find({}).toArray(),
      db.collection('vouchers').find({}).toArray(),
      db.collection('orders').find({}).sort({ createdAt: -1 }).limit(250).toArray()
    ]);
    return {
      cafe: stripMongoId(cafeDoc) || DEFAULT_DATA.cafe,
      tables: tables.map(stripMongoId),
      menu: menu.map(stripMongoId),
      vouchers: vouchers.map(stripMongoId),
      orders: orders.map(stripMongoId)
    };
  }
  const local = await readLocalDb();
  return {
    cafe: local.cafe,
    tables: local.tables,
    menu: local.menu,
    vouchers: local.vouchers,
    orders: local.orders
  };
}

async function getUserByEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return null;
  const db = await getMongoDb();
  if (db) {
    return stripMongoId(await db.collection('users').findOne({ email: clean }));
  }
  const local = await readLocalDb();
  return local.users.find((u) => u.email.toLowerCase() === clean) || null;
}

async function getUserById(id) {
  const db = await getMongoDb();
  if (db) {
    return stripMongoId(await db.collection('users').findOne({ id }));
  }
  const local = await readLocalDb();
  return local.users.find((u) => u.id === id) || null;
}

async function listUsers() {
  const db = await getMongoDb();
  if (db) {
    const docs = await db.collection('users').find({}).sort({ createdAt: -1 }).toArray();
    return docs.map(sanitizeUser);
  }
  const local = await readLocalDb();
  return local.users.map(sanitizeUser);
}

async function createUser({ name, email, password, role }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim().slice(0, 60);
  if (!cleanName) throw new Error('Name is required.');
  if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Valid email is required.');
  if (role !== 'admin' && role !== 'super_admin') throw new Error('Invalid role.');

  const existing = await getUserByEmail(cleanEmail);
  if (existing) throw new Error('An account with this email already exists.');

  const now = new Date().toISOString();
  const user = {
    id: `usr-${crypto.randomBytes(5).toString('hex')}`,
    name: cleanName,
    email: cleanEmail,
    passwordHash: hashPassword(password),
    role,
    active: true,
    createdAt: now,
    updatedAt: now
  };

  const db = await getMongoDb();
  if (db) {
    await db.collection('users').insertOne({ ...user });
    return sanitizeUser(user);
  }
  const local = await readLocalDb();
  local.users.push(user);
  await writeLocalDb(local);
  return sanitizeUser(user);
}

async function updateUser(id, updates) {
  const now = new Date().toISOString();
  const patch = { updatedAt: now };
  if (typeof updates.name === 'string' && updates.name.trim()) patch.name = updates.name.trim().slice(0, 60);
  if (updates.role === 'admin' || updates.role === 'super_admin') patch.role = updates.role;
  if (typeof updates.active === 'boolean') patch.active = updates.active;
  if (typeof updates.password === 'string' && updates.password.length > 0) {
    patch.passwordHash = hashPassword(updates.password);
  }

  const db = await getMongoDb();
  if (db) {
    const res = await db
      .collection('users')
      .findOneAndUpdate({ id }, { $set: patch }, { returnDocument: 'after' });
    return sanitizeUser(res);
  }
  const local = await readLocalDb();
  const idx = local.users.findIndex((u) => u.id === id);
  if (idx < 0) return null;
  local.users[idx] = { ...local.users[idx], ...patch };
  await writeLocalDb(local);
  return sanitizeUser(local.users[idx]);
}

async function deleteUser(id) {
  const db = await getMongoDb();
  if (db) {
    const res = await db.collection('users').deleteOne({ id });
    return res.deletedCount > 0;
  }
  const local = await readLocalDb();
  const before = local.users.length;
  local.users = local.users.filter((u) => u.id !== id);
  if (local.users.length === before) return false;
  await writeLocalDb(local);
  return true;
}

async function updateCafeSettings(updates) {
  const patch = { updatedAt: new Date().toISOString() };
  if (typeof updates.name === 'string' && updates.name.trim()) patch.name = updates.name.trim().slice(0, 80);
  if (typeof updates.tagline === 'string') patch.tagline = updates.tagline.trim().slice(0, 140);
  if (typeof updates.upiId === 'string' && updates.upiId.trim()) patch.upiId = updates.upiId.trim().slice(0, 80);
  if (typeof updates.upiPayeeName === 'string' && updates.upiPayeeName.trim()) {
    patch.upiPayeeName = updates.upiPayeeName.trim().slice(0, 80);
  }

  const db = await getMongoDb();
  if (db) {
    const updated = await db
      .collection('cafes')
      .findOneAndUpdate({ id: 'default' }, { $set: patch }, { returnDocument: 'after', upsert: true });
    return stripMongoId(updated);
  }
  const local = await readLocalDb();
  local.cafe = { ...local.cafe, ...patch };
  await writeLocalDb(local);
  return local.cafe;
}

async function addMenuItem(input) {
  const name = String(input.name || '').trim().slice(0, 80);
  const category = String(input.category || 'Quick Bites').trim().slice(0, 40) || 'Quick Bites';
  const price = Math.round(Number(input.price));
  const prepMinutes = Math.max(1, Math.min(60, Math.round(Number(input.prepMinutes) || 5)));
  const description = String(input.description || '').trim().slice(0, 220);
  if (!name) throw new Error('Item name is required.');
  if (!Number.isFinite(price) || price <= 0) throw new Error('Valid positive price is required.');

  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  const item = {
    id: `${slug || 'item'}-${crypto.randomBytes(2).toString('hex')}`,
    name,
    category,
    price,
    prepMinutes,
    veg: input.veg !== false,
    popular: Boolean(input.popular),
    available: input.available !== false,
    description: description || `Freshly prepared ${name}.`
  };

  const db = await getMongoDb();
  if (db) {
    await db.collection('menu_items').insertOne({ ...item });
    return item;
  }
  const local = await readLocalDb();
  local.menu.push(item);
  await writeLocalDb(local);
  return item;
}

async function updateMenuItem(id, updates) {
  const patch = {};
  if (typeof updates.available === 'boolean') patch.available = updates.available;
  if (typeof updates.popular === 'boolean') patch.popular = updates.popular;
  if (typeof updates.price === 'number' && updates.price > 0) patch.price = Math.round(updates.price);
  if (typeof updates.name === 'string' && updates.name.trim()) patch.name = updates.name.trim().slice(0, 80);
  if (typeof updates.category === 'string' && updates.category.trim()) {
    patch.category = updates.category.trim().slice(0, 40);
  }
  if (typeof updates.description === 'string') patch.description = updates.description.trim().slice(0, 220);

  const db = await getMongoDb();
  if (db) {
    const updated = await db
      .collection('menu_items')
      .findOneAndUpdate({ id }, { $set: patch }, { returnDocument: 'after' });
    return stripMongoId(updated);
  }
  const local = await readLocalDb();
  const item = local.menu.find((m) => m.id === id);
  if (!item) return null;
  Object.assign(item, patch);
  await writeLocalDb(local);
  return item;
}

async function deleteMenuItem(id) {
  const db = await getMongoDb();
  if (db) {
    const res = await db.collection('menu_items').deleteOne({ id });
    return res.deletedCount > 0;
  }
  const local = await readLocalDb();
  const before = local.menu.length;
  local.menu = local.menu.filter((m) => m.id !== id);
  if (local.menu.length === before) return false;
  await writeLocalDb(local);
  return true;
}

async function addTable({ label, area }) {
  const db = await getMongoDb();
  if (db) {
    const last = await db.collection('tables').find({}).sort({ id: -1 }).limit(1).toArray();
    const maxId = last.length > 0 ? Number(last[0].id) || 0 : 0;
    const newId = maxId + 1;
    const table = {
      id: newId,
      label: typeof label === 'string' && label.trim() ? label.trim().slice(0, 40) : `Table ${newId}`,
      area: typeof area === 'string' && area.trim() ? area.trim().slice(0, 40) : 'Main Seating'
    };
    await db.collection('tables').insertOne({ ...table });
    const tables = await db.collection('tables').find({}).sort({ id: 1 }).toArray();
    return { table, tables: tables.map(stripMongoId) };
  }

  const local = await readLocalDb();
  const maxId = local.tables.reduce((max, t) => Math.max(max, Number(t.id) || 0), 0);
  const newId = maxId + 1;
  const table = {
    id: newId,
    label: typeof label === 'string' && label.trim() ? label.trim().slice(0, 40) : `Table ${newId}`,
    area: typeof area === 'string' && area.trim() ? area.trim().slice(0, 40) : 'Main Seating'
  };
  local.tables.push(table);
  await writeLocalDb(local);
  return { table, tables: local.tables };
}

async function deleteTable(targetId) {
  const db = await getMongoDb();
  if (db) {
    const res = await db.collection('tables').deleteOne({ id: targetId });
    if (res.deletedCount === 0) return null;
    const tables = await db.collection('tables').find({}).sort({ id: 1 }).toArray();
    return tables.map(stripMongoId);
  }

  const local = await readLocalDb();
  const before = local.tables.length;
  local.tables = local.tables.filter((t) => Number(t.id) !== targetId);
  if (local.tables.length === before) return null;
  await writeLocalDb(local);
  return local.tables;
}

async function toggleVoucher(code, active) {
  const clean = String(code || '').trim().toUpperCase();
  const db = await getMongoDb();
  if (db) {
    const updated = await db
      .collection('vouchers')
      .findOneAndUpdate({ code: clean }, { $set: { active: Boolean(active) } }, { returnDocument: 'after' });
    return stripMongoId(updated);
  }
  const local = await readLocalDb();
  const v = local.vouchers.find((item) => item.code.toUpperCase() === clean);
  if (!v) return null;
  v.active = Boolean(active);
  await writeLocalDb(local);
  return v;
}

async function addVoucher(input) {
  const code = String(input.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
  const title = String(input.title || '').trim().slice(0, 60);
  const type = input.type === 'percent' ? 'percent' : 'flat';
  const value = Math.round(Number(input.value));
  const minOrder = Math.max(0, Math.round(Number(input.minOrder) || 0));
  const maxDiscount = Math.max(value, Math.round(Number(input.maxDiscount) || value));
  if (!code) throw new Error('Voucher code is required.');
  if (!Number.isFinite(value) || value <= 0) throw new Error('Positive discount value is required.');

  const voucher = {
    code,
    title: title || `${code} Offer`,
    description:
      String(input.description || '').trim().slice(0, 140) ||
      (type === 'percent'
        ? `${value}% OFF (up to ₹${maxDiscount}) on orders ₹${minOrder}+`
        : `Flat ₹${value} OFF on orders ₹${minOrder}+`),
    type,
    value,
    minOrder,
    maxDiscount,
    active: true,
    badge: type === 'percent' ? `${value}% OFF` : `₹${value} OFF`
  };

  const db = await getMongoDb();
  if (db) {
    const existing = await db.collection('vouchers').findOne({ code });
    if (existing) throw new Error('Voucher code already exists.');
    await db.collection('vouchers').insertOne({ ...voucher });
    return voucher;
  }
  const local = await readLocalDb();
  if (local.vouchers.some((v) => v.code.toUpperCase() === code)) {
    throw new Error('Voucher code already exists.');
  }
  local.vouchers.push(voucher);
  await writeLocalDb(local);
  return voucher;
}

async function createPaymentIntent(intent) {
  const db = await getMongoDb();
  if (db) {
    await db.collection('payment_intents').insertOne({ ...intent });
    return intent;
  }
  const local = await readLocalDb();
  local.paymentIntents[intent.intentId] = intent;
  await writeLocalDb(local);
  return intent;
}

async function getPaymentIntent(intentId) {
  const db = await getMongoDb();
  if (db) {
    return stripMongoId(await db.collection('payment_intents').findOne({ intentId }));
  }
  const local = await readLocalDb();
  return local.paymentIntents[intentId] || null;
}

async function verifyPaymentIntent(intentId, { methodLabel, providerRef }) {
  const now = new Date().toISOString();
  const db = await getMongoDb();
  if (db) {
    const existing = stripMongoId(await db.collection('payment_intents').findOne({ intentId }));
    if (!existing) return null;
    if (existing.status === 'paid') return existing;
    const updated = await db.collection('payment_intents').findOneAndUpdate(
      { intentId },
      { $set: { status: 'paid', paidAt: now, methodLabel, providerRef } },
      { returnDocument: 'after' }
    );
    return stripMongoId(updated);
  }
  const local = await readLocalDb();
  const intent = local.paymentIntents[intentId];
  if (!intent) return null;
  if (intent.status === 'paid') return intent;
  intent.status = 'paid';
  intent.paidAt = now;
  intent.methodLabel = methodLabel;
  intent.providerRef = providerRef;
  await writeLocalDb(local);
  return intent;
}

async function allocateOrderNumber() {
  const db = await getMongoDb();
  if (db) {
    const doc = await db.collection('counters').findOneAndUpdate(
      { _id: 'orderNumber' },
      { $inc: { seq: 1 } },
      { returnDocument: 'before', upsert: true }
    );
    return doc && typeof doc.seq === 'number' ? doc.seq : DEFAULT_DATA.nextOrderNumber;
  }
  const local = await readLocalDb();
  const num = local.nextOrderNumber++;
  await writeLocalDb(local);
  return num;
}

async function createOrder(order, paymentIntentId) {
  const db = await getMongoDb();
  if (db) {
    await db.collection('orders').insertOne({ ...order });
    if (paymentIntentId) {
      await db
        .collection('payment_intents')
        .updateOne({ intentId: paymentIntentId }, { $set: { usedByOrderId: order.id } });
    }
    return order;
  }
  const local = await readLocalDb();
  if (paymentIntentId && local.paymentIntents[paymentIntentId]) {
    local.paymentIntents[paymentIntentId].usedByOrderId = order.id;
  }
  local.orders.push(order);
  await writeLocalDb(local);
  return order;
}

async function listOrders({ status, table } = {}) {
  const db = await getMongoDb();
  let orders;
  if (db) {
    const query = {};
    if (status) {
      query.status = { $in: String(status).split(',') };
    }
    if (table) {
      query.tableNumber = String(table);
    }
    const docs = await db.collection('orders').find(query).sort({ createdAt: -1 }).limit(300).toArray();
    orders = docs.map(stripMongoId);
    return orders;
  }
  const local = await readLocalDb();
  orders = [...local.orders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  if (status) {
    const allowed = String(status).split(',');
    orders = orders.filter((o) => allowed.includes(o.status));
  }
  if (table) {
    orders = orders.filter((o) => String(o.tableNumber) === String(table));
  }
  return orders;
}

async function getOrderById(id) {
  const db = await getMongoDb();
  if (db) {
    return stripMongoId(await db.collection('orders').findOne({ id }));
  }
  const local = await readLocalDb();
  return local.orders.find((o) => o.id === id) || null;
}

async function updateOrderStatus(id, { status, note }) {
  const now = new Date().toISOString();
  const db = await getMongoDb();
  if (db) {
    const existing = stripMongoId(await db.collection('orders').findOne({ id }));
    if (!existing) return null;
    if (existing.status === status) return existing;
    const entry = { status, at: now, message: note };
    const updated = await db.collection('orders').findOneAndUpdate(
      { id },
      { $set: { status, updatedAt: now }, $push: { statusHistory: entry } },
      { returnDocument: 'after' }
    );
    return stripMongoId(updated);
  }
  const local = await readLocalDb();
  const order = local.orders.find((o) => o.id === id);
  if (!order) return null;
  if (order.status === status) return order;
  order.status = status;
  order.updatedAt = now;
  order.statusHistory.push({ status, at: now, message: note });
  await writeLocalDb(local);
  return order;
}

async function updateOrderPayment(id, paymentStatus) {
  const now = new Date().toISOString();
  const db = await getMongoDb();
  if (db) {
    const existing = stripMongoId(await db.collection('orders').findOne({ id }));
    if (!existing) return null;
    const paymentDetails = { ...(existing.paymentDetails || {}) };
    if (paymentStatus === 'paid') {
      paymentDetails.paidAt = now;
      if (existing.paymentMethod === 'cash') paymentDetails.label = 'Cash (Collected)';
    } else {
      paymentDetails.paidAt = null;
    }
    const updated = await db.collection('orders').findOneAndUpdate(
      { id },
      { $set: { paymentStatus, updatedAt: now, paymentDetails } },
      { returnDocument: 'after' }
    );
    return stripMongoId(updated);
  }
  const local = await readLocalDb();
  const order = local.orders.find((o) => o.id === id);
  if (!order) return null;
  order.paymentStatus = paymentStatus;
  order.updatedAt = now;
  if (paymentStatus === 'paid') {
    order.paymentDetails.paidAt = now;
    if (order.paymentMethod === 'cash') order.paymentDetails.label = 'Cash (Collected)';
  } else {
    order.paymentDetails.paidAt = null;
  }
  await writeLocalDb(local);
  return order;
}

async function getSuperAdminOverview() {
  const [snapshot, users, storage] = await Promise.all([getStoreSnapshot(), listUsers(), getStorageInfo()]);
  const paidOrders = snapshot.orders.filter((o) => o.status !== 'cancelled' && o.paymentStatus === 'paid');
  const totalRevenue = paidOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
  const activeOrders = snapshot.orders.filter((o) => ['pending', 'preparing', 'ready'].includes(o.status)).length;
  return {
    storage,
    cafe: snapshot.cafe,
    stats: {
      totalRevenue,
      totalOrders: snapshot.orders.length,
      activeOrders,
      menuCount: snapshot.menu.length,
      tableCount: snapshot.tables.length,
      voucherCount: snapshot.vouchers.length,
      userCount: users.length
    },
    users,
    vouchers: snapshot.vouchers,
    recentOrders: snapshot.orders.slice(0, 25)
  };
}

module.exports = {
  getStorageInfo,
  getStoreSnapshot,
  getUserByEmail,
  getUserById,
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  updateCafeSettings,
  addMenuItem,
  updateMenuItem,
  deleteMenuItem,
  addTable,
  deleteTable,
  addVoucher,
  toggleVoucher,
  createPaymentIntent,
  getPaymentIntent,
  verifyPaymentIntent,
  allocateOrderNumber,
  createOrder,
  listOrders,
  getOrderById,
  updateOrderStatus,
  updateOrderPayment,
  getSuperAdminOverview
};
