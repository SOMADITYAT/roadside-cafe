# Kettli — Craft Chai & Street Kitchen

Table QR ordering, real-time Kitchen Display System (KDS), Cash & UPI payment verification, voucher engine, and Supabase PostgreSQL backend.

## Architecture
- **Customer Mobile App (`/`)**: Mobile-first table ordering (`/?table=1`), built-in QR camera scanner, zone-grouped floor picker, promo vouchers (`WELCOME15`, `CHAI20`, `KETTLI50`), UPI/Cash checkout, and live order tracking.
- **Kitchen Display System (`/kitchen`)**: 3-column live order board (`New Orders`, `In Preparation`, `Ready to Serve`), audio alert toggle, cash collection tracking, and order history.
- **Tables & Operations Console (`/admin`)**: Printable table QR stands, live table occupancy badges, cafe/UPI configuration, menu stock toggles, and Supabase connection status.
- **Database (`data/store.js` + `supabase/schema.sql`)**: Uses Supabase PostgreSQL via `@supabase/supabase-js` when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set, with automatic local JSON / serverless `/tmp` fallback when unconfigured.

## Supabase Setup
1. Create a project at https://supabase.com and open **SQL Editor**.
2. Paste and run the contents of `supabase/schema.sql`.
3. Copy `.env.example` to `.env` (or add these to **Vercel → Project Settings → Environment Variables**):
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_ANON_KEY`

## Run Locally
```powershell
npm install
npm start
```
