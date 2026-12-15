-- Kettli Cafe OS — Supabase PostgreSQL Schema
-- Run this SQL once in your Supabase SQL Editor (https://supabase.com/dashboard)

create sequence if not exists order_number_seq start 101;

create table if not exists cafe_settings (
  id integer primary key default 1 check (id = 1),
  name text not null default 'Kettli',
  tagline text not null default 'Craft Chai & Street Kitchen',
  upi_id text not null default 'kettli@okaxis',
  upi_payee_name text not null default 'Kettli Craft Kitchen',
  currency text not null default 'INR',
  updated_at timestamptz not null default now()
);

create table if not exists cafe_tables (
  id integer primary key,
  label text not null,
  area text not null default 'Main Floor',
  seats integer not null default 4,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists menu_items (
  id text primary key,
  name text not null,
  category text not null,
  price integer not null check (price > 0),
  prep_minutes integer not null default 5,
  veg boolean not null default true,
  popular boolean not null default false,
  available boolean not null default true,
  description text not null default '',
  sort_order integer not null default 0
);

create table if not exists vouchers (
  code text primary key,
  title text not null,
  description text not null,
  type text not null check (type in ('flat', 'percent')),
  value integer not null check (value > 0),
  min_order integer not null default 0,
  max_discount integer,
  active boolean not null default true,
  badge text not null default 'OFFER'
);

create table if not exists payment_intents (
  intent_id text primary key,
  amount integer not null,
  subtotal_amount integer not null,
  discount_amount integer not null default 0,
  voucher_code text,
  table_number text not null,
  status text not null default 'pending' check (status in ('pending', 'paid')),
  upi_uri text not null,
  method_label text,
  provider_ref text,
  used_by_order_id text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create table if not exists orders (
  id text primary key,
  order_number integer not null default nextval('order_number_seq'),
  table_number text not null,
  customer_name text not null default '',
  customer_phone text not null default '',
  notes text not null default '',
  items jsonb not null,
  subtotal_amount integer not null,
  discount_amount integer not null default 0,
  voucher_code text,
  total_amount integer not null,
  estimated_minutes integer not null default 6,
  payment_method text not null check (payment_method in ('cash', 'online')),
  payment_status text not null check (payment_status in ('cash_due', 'paid')),
  payment_details jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'preparing', 'ready', 'served', 'cancelled')),
  status_history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_status_created on orders (status, created_at desc);
create index if not exists idx_orders_table on orders (table_number);

-- Seed default cafe settings
insert into cafe_settings (id, name, tagline, upi_id, upi_payee_name, currency)
values (1, 'Kettli', 'Craft Chai & Street Kitchen', 'kettli@okaxis', 'Kettli Craft Kitchen', 'INR')
on conflict (id) do nothing;

-- Seed default tables
insert into cafe_tables (id, label, area, seats) values
  (1, 'Table 01', 'Patio Shade', 2),
  (2, 'Table 02', 'Patio Shade', 4),
  (3, 'Table 03', 'Courtyard', 4),
  (4, 'Table 04', 'Courtyard', 4),
  (5, 'Table 05', 'Window Counter', 2),
  (6, 'Table 06', 'Window Counter', 6)
on conflict (id) do nothing;

-- Seed menu items
insert into menu_items (id, name, category, price, prep_minutes, veg, popular, available, description, sort_order) values
  ('masala-chai', 'Kulhad Masala Chai', 'Chai & Brews', 25, 4, true, true, true, 'Slow-simmered Assam tea with crushed ginger and green cardamom in clay kulhad.', 1),
  ('adrak-chai', 'Adrak Elaichi Cutting', 'Chai & Brews', 20, 4, true, false, true, 'Strong half-glass kadak chai brewed with fresh root ginger.', 2),
  ('cold-coffee', 'House Cold Coffee', 'Chai & Brews', 70, 5, true, true, true, 'Chilled espresso blend whipped with whole milk and raw cane sugar.', 3),
  ('nimbu-soda', 'Black Salt Lime Fizz', 'Coolers', 40, 3, true, false, true, 'Fresh pressed lime, roasted cumin, and kala namak over soda.', 4),
  ('bun-maska', 'Charcoal Bun Maska', 'Small Plates', 40, 4, true, true, true, 'Warm brioche bun griddled crisp with salted white butter.', 5),
  ('vada-pav', 'Bombay Vada Pav', 'Small Plates', 35, 5, true, true, true, 'Spiced potato fritter in soft ladi pav with dry garlic thecha.', 6),
  ('samosa-plate', 'Crisp Punjabi Samosa (2 pcs)', 'Small Plates', 40, 5, true, false, true, 'Flaky pastry filled with spiced potatoes, served with mint & tamarind chutneys.', 7),
  ('masala-maggi', 'Street Masala Maggi', 'Hot Bowls & Toast', 60, 7, true, true, true, 'Wok-tossed noodles with onions, green chillies, and house masala.', 8),
  ('cheese-maggi', 'Aged Cheddar Maggi', 'Hot Bowls & Toast', 85, 8, true, false, true, 'Classic street Maggi finished with melted cheddar and black pepper.', 9),
  ('bombay-sandwich', 'Triple-Decker Club Grill', 'Hot Bowls & Toast', 80, 8, true, true, true, 'Toasted sourdough layers with spiced potato, cucumber, mint chutney & cheese.', 10),
  ('peri-peri-fries', 'Hand-Cut Peri Fries', 'Hot Bowls & Toast', 90, 7, true, false, true, 'Twice-fried potato batons dusted with smoked chilli & garlic aioli.', 11),
  ('brownie-icecream', 'Dark Chocolate Brownie', 'Desserts', 95, 5, true, false, true, 'Warm 70% dark chocolate walnut brownie with vanilla bean scoop.', 12)
on conflict (id) do nothing;

-- Seed vouchers
insert into vouchers (code, title, description, type, value, min_order, max_discount, active, badge) values
  ('WELCOME15', 'First Table Order', 'Flat ₹15 off on orders of ₹50 or more', 'flat', 15, 50, 15, true, 'FLAT ₹15'),
  ('CHAI20', 'Chai & Bites Pair', '20% off (up to ₹40) on orders of ₹80+', 'percent', 20, 80, 40, true, '20% OFF'),
  ('KETTLI50', 'Table Feast Credit', 'Flat ₹50 off on orders of ₹199 or more', 'flat', 50, 199, 50, true, 'SAVE ₹50')
on conflict (id) do nothing;

-- Enable Realtime updates
alter publication supabase_realtime add table orders;
alter publication supabase_realtime add table menu_items;
alter publication supabase_realtime add table cafe_tables;

-- Row Level Security (server uses service_role key; anon can read menu/tables/vouchers)
alter table cafe_settings enable row level security;
alter table cafe_tables enable row level security;
alter table menu_items enable row level security;
alter table vouchers enable row level security;
alter table payment_intents enable row level security;
alter table orders enable row level security;

create policy "Public read cafe_settings" on cafe_settings for select using (true);
create policy "Public read cafe_tables" on cafe_tables for select using (true);
create policy "Public read menu_items" on menu_items for select using (true);
create policy "Public read vouchers" on vouchers for select using (true);
create policy "Public read orders" on orders for select using (true);

-- Staff accounts are private; only server-side service role can access them.
create table if not exists staff_users(id uuid primary key default gen_random_uuid(),email text not null unique,full_name text not null,role text not null check(role in('cook','admin','super_admin')),password_hash text not null,active boolean not null default true,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create index if not exists staff_users_role_active_idx on staff_users(role,active);
alter table staff_users enable row level security;
