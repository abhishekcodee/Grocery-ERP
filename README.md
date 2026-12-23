# Grocery ERP

Multi-shop (multi-tenant) grocery ERP. Flask + SQLite, no build step.

**Live app:** https://grocery-erp.amanupadhyay2030.workers.dev
· **Android APK:** https://github.com/abhishekcodee/Grocery-ERP/releases/download/android-latest/GroceryERP.apk
· Platform admin: *Platform admin sign in* on the login page

    pip install -r requirements.txt
    python app.py          # http://localhost:5000   (PORT=8080 python app.py to change)

## Shops and the platform admin

* **Every shop has its own SQLite database file** (`DATA_DIR/shops/<code>-<random>.db`). Shops never share or merge data.
  A small master database (`DATA_DIR/master.db`) only lists the shops and the platform admins.
* **Platform admin** signs in with *Platform admin sign in* on the login page (no shop code). Default account:
  `amanupadhyay2030@gmail.com`; only a hash of its password is stored in the code. Change it under *My account* after the first sign-in,
  or set `SUPERADMIN_USERNAME` / `SUPERADMIN_PASSWORD` env vars before the first start.
* The platform admin **creates shops** (shop code + the shop's admin login), **pauses / activates** them, sets an **access-till date**
  (expired or paused shops cannot sign in and are signed out), **resets passwords**, **downloads a backup** of one shop's database,
  and **deletes** shops (the database file is kept on disk). Everything is recorded in the platform activity log.
  The platform admin cannot open a shop's data.
* **Shop staff** sign in with *shop code + username + password*. A link like `https://your-site/?shop=CODE` pre-fills the code.
* Upgrading from the single-shop version: an existing `grocery.db` (or `ERP_DB`) becomes the shop with code `main`.

* **Backups across resets:** *Download all shops* (platform console) saves the master database and every shop in one zip;
  *Restore all* puts everything back, e.g. after a free-plan server reset. Each shop can also be restored on its own.
* Sign-in tips: usernames are not case-sensitive, and staff can type the shop code or the shop name.

**Time zone:** all dates and times use India time (IST), whatever the server's clock is set to. Set `APP_TZ` (e.g. `Asia/Dubai`) for another country.

`DATA_DIR` defaults to `./data` (or the folder of `ERP_DB` if that is set). **It must be on persistent storage in production**
(on Render: a disk, see below) - otherwise every restart deletes all shops.

## Easy to use

* **English / हिंदी:** switch on the login page, in the profile menu, Settings or Help. Labels use everyday words
  (New Bill, Khata, Cash Box…) - `static/lang.js` holds the plain-English and Hindi wording.
* **Simple mode (default):** godowns, batch numbers, orders to suppliers and extra reports stay hidden until the owner turns on
  *Settings → Extra features*.
* The **Dashboard** starts with buttons for daily jobs (make a bill, stock arrived, collect udhaar, add expense, add item, close the day),
  and **Help** has step-by-step guides in both languages.

## Interface

No build step and no runtime dependencies; everything is in `static/`:

| File | What it holds |
|---|---|
| `app.css` | Design tokens (colours, radii, shadows for light and dark), components, motion, responsive rules |
| `ui.js` | Count-up numbers, gliding tabs, tilt and ripple, skeletons, table sorting / pages / phone cards, date-range picker |
| `charts.js` | Small SVG chart library (area, columns, waterfall, donut, split bar, ranked bars) with tooltips and keyboard support |
| `dashboard.js` | The dashboard. Uses only the existing API; shows an empty state when there is no data |
| `app.js` | Every other page | 
| `fonts/` | Anek (Latin and Devanagari), self-hosted, SIL Open Font License |

All motion follows the system's *reduce motion* setting. The light theme is the default; dark mode is in the top bar.

## Android app (APK)

`android/` is a small native Android app (WebView) that opens the ERP server, so phone and website share the same data.
It keeps users signed in, prints invoices/labels/reports through Android printing, saves CSV exports and backups to Downloads,
opens WhatsApp/phone links in their apps and shows a retry screen when offline.

* **Download:** GitHub → *Releases* → **android-latest** → `GroceryERP.apk`. On the phone allow *Install unknown apps*.
* **Build:** `.github/workflows/android-apk.yml` builds it on every change under `android/` (and on demand via *Run workflow*,
  where you can set a different server URL). Pushes to `main` update the `android-latest` release.
* **Signing:** without secrets the APK is signed with a temporary debug key, so a new version may need the old one uninstalled first.
  For in-place updates add repo secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
* Local build: `cd android && gradle assembleRelease -PserverUrl=https://your-server/` (needs the Android SDK).

## Modules

| Area | What you get |
|---|---|
| **Billing (POS)** | Barcode/SKU scan, category filter, GST-inclusive prices, discount in ₹ or %, round-off, cash / UPI / card / **split** / **udhaar** (credit), cash-tendered → change, **hold & resume bills**, quick-add customer, loyalty points earn & redeem, credit-limit check, WhatsApp bill, printable thermal invoice (MRP savings, amount in words, CGST/SGST). Shortcuts F2/F4/F8/F9. |
| **Sales & Returns** | Invoice list with filters, cancel (stock + credit reversed), **partial sales returns** with credit notes (cash/UPI refund or adjust in customer account, restock or mark damaged). |
| **Cash register** | Open with opening cash, live expected cash (cash sales, refunds, receipts, supplier payments, cash expenses), close with counted cash → short/excess, history. |
| **Products** | Brand, category, HSN, MRP/cost/price, margin %, reorder level, expiry, **CSV import/export**, **barcode label printing** (Code 128), per-product stock history. |
| **Godowns & batches** | Multiple godowns/stores with a default; stock kept per **godown + batch** (batch no, expiry, cost). Sales, transfers and supplier returns pick **earliest-expiry-first (FEFO)** automatically; returns and cancellations go back to the original batch. Cost of goods sold uses the real batch cost. **Stock transfers** with printable challan, POS "billing from" godown per counter. Existing stock moves into a `Main Store / OPENING` batch on upgrade. |
| **Stock** | Stock by godown, batch-wise stock & expiry, transfers, movement log (godown + batch), manual adjustments with reasons, **stock take** per godown. |
| **Purchases** | Purchase bills (update stock, cost, optional new selling price/MRP, expiry), **purchase orders** (auto-suggest from low stock, print, receive into a bill), **returns to supplier** with debit notes. |
| **Customers / Suppliers** | Opening balance, credit limit, loyalty points, payments, full **ledger statement** with running balance (printable), customer bill history, WhatsApp payment reminders. |
| **Expenses** | Rent, salary, electricity… by category and payment mode. |
| **Reports** (CSV + print) | Daily sales, by product / category / cashier / hour, payment modes, returns, top customers, **Profit & Loss**, **day book**, expenses, purchase register, dues, GST by rate, **HSN-wise GST**, stock valuation (batch cost & MRP), stock by godown, batch-wise stock, batch-wise expiry, stock transfers, low stock, dead stock. |
| **Users & roles** | Admin / Manager / Cashier with server-side permissions, **activity (audit) log**, database **backup download**. |

## Deploy

Architecture: a **Cloudflare Worker** (`src/worker.js`) serves the frontend (`static/`) and proxies `/api`, `/invoice`
and `/print` to the **Flask backend**. The browser only ever talks to the Worker domain, so login cookies are first-party and no CORS is needed.

### 1. Backend → Render
New → **Blueprint** → pick this repo. `render.yaml` creates `grocery-erp-api` (gunicorn, `SECRET_KEY` generated, health check `/api/health`).
**For real shops use a paid instance with a disk:** set `plan: starter`, uncomment the `disk` block and the `DATA_DIR=/var/data` variable.
On the free plan the filesystem is wiped on every restart/deploy, which deletes every shop.

Other hosts: the `Dockerfile` runs anywhere (Railway, Fly.io, a VPS). Mount a volume at `/data` and set `COOKIE_SECURE=1` behind HTTPS.

### 2. Frontend → Cloudflare Workers
Set `BACKEND_URL` in `wrangler.toml` (or in the dashboard: Worker → Settings → Variables) to the backend URL, then either

* **Dashboard:** Workers & Pages → Create → Import a repository → this repo, branch `main`. Leave the build command empty;
  deploy command `npx wrangler deploy`. Every push to `main` redeploys.
* **CLI:** `npx wrangler deploy`
* **GitHub Actions (optional):** add repo secrets `CLOUDFLARE_API_TOKEN` (template *Edit Cloudflare Workers*) and `CLOUDFLARE_ACCOUNT_ID`;
  `.github/workflows/deploy-cloudflare.yml` deploys on every push to `main`.

Open `https://grocery-erp.<your-subdomain>.workers.dev` and sign in. Change the admin password right away.
The Worker pings the backend every 10 minutes (cron trigger) so a free Render instance stays awake, and retries for up to 45 s while it wakes up.
If the login page says the backend is unreachable, the Render service is still waking up (free plan) or `BACKEND_URL` is wrong.

Local test: run `python app.py`, then `npx wrangler dev --var BACKEND_URL:http://127.0.0.1:5000`.

**Vercel (alternative, not used for the live app):** `vercel.json` does the same proxying; replace `YOUR-RENDER-SERVICE` with your Render hostname.
