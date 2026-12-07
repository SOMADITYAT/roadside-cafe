const fs = require('fs');
const os = require('os');
const path = require('path');

const DB_PATH = process.env.VERCEL
  ? path.join(os.tmpdir(), 'roadside-cafe-db.json')
  : path.join(__dirname, 'db.json');

const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const KV_KEY = 'roadside_cafe_db_v1';

const DEFAULT_DATA = {
  cafe: {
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

function normalizeDb(parsed) {
  const data = parsed || JSON.parse(JSON.stringify(DEFAULT_DATA));
  if (!data.paymentIntents) data.paymentIntents = {};
  if (!data.orders) data.orders = [];
  if (!data.tables) data.tables = DEFAULT_DATA.tables;
  if (!data.menu) data.menu = DEFAULT_DATA.menu;
  if (!data.vouchers) data.vouchers = DEFAULT_DATA.vouchers;
  if (!data.cafe) data.cafe = DEFAULT_DATA.cafe;
  if (!data.nextOrderNumber) data.nextOrderNumber = 101;
  return data;
}

function ensureDb() {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DATA, null, 2), 'utf8');
  }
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

async function readDb() {
  if (KV_URL && KV_TOKEN) {
    const out = await kvRequest(['GET', KV_KEY]);
    if (!out || !out.result) {
      const fresh = JSON.parse(JSON.stringify(DEFAULT_DATA));
      await writeDb(fresh);
      return fresh;
    }
    return normalizeDb(JSON.parse(out.result));
  }

  ensureDb();
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  return normalizeDb(JSON.parse(raw));
}

async function writeDb(data) {
  if (KV_URL && KV_TOKEN) {
    await kvRequest(['SET', KV_KEY, JSON.stringify(data)]);
    return;
  }

  const tempPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_PATH);
}

module.exports = {
  readDb,
  writeDb
};
