# Tapri & Brew — Roadside Cafe Ordering System

A complete table-QR ordering, real-time kitchen display, and Cash/Online payment app for a roadside cafe.

## Features
- **Table QR Ordering (`/?table=3`)**: Customers scan the QR code on their table with their phone camera to open the menu pre-tagged with their table number.
- **Cash or Online Payment**:
  - **Online / UPI**: Generates a payment intent and scannable UPI QR + `upi://pay` deep link. Online payment must be completed before the order is sent to the cook.
  - **Cash**: Sends the order directly to the kitchen marked `Cash Due`, and the counter/cook can mark cash collected once paid.
- **Live Order Tracking (SSE)**: Customer phones receive instant real-time updates as the cook moves the order through `Sent to Cook` -> `Preparing` -> `Ready!` (with sound & vibration alert) -> `Served`.
- **Cook / Kitchen Display (`/kitchen`)**: Live incoming order tickets, one-tap status buttons, cooking notes, cash collection button, and daily paid revenue stats.
- **Table QRs & Menu Admin (`/admin`)**: Auto-detects your Wi-Fi LAN IP for phone scanning, generates printable QR tent cards per table, lets you customize your UPI ID, and toggles menu item availability (`In Stock` / `Sold Out`).

## Run Locally
```powershell
npm install
npm start
```
Then open:
- Customer Order Page: http://localhost:3000/?table=1
- Cook / Kitchen Display: http://localhost:3000/kitchen
- Table QR & Menu Admin: http://localhost:3000/admin
