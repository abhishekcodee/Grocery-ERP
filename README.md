# Grocery ERP

Flask + SQLite. No build step.

    pip install -r requirements.txt
    python app.py          # http://localhost:5000   (PORT=8080 python app.py to change)

Login: **admin / admin123** (change in Settings). Data lives in `grocery.db` (sample products are seeded on first run; delete the file to reset).

Modules: Dashboard, POS billing (GST-inclusive, cash/UPI/card/credit, printable invoice), Products, Purchases (updates stock + cost),
Sales/cancel, Customers (udhaar + payments), Suppliers (payables), Stock adjustments + log, Reports (CSV export), Settings.

## Deploy

**Backend → Render:** New → Blueprint → pick this repo (uses `render.yaml`: gunicorn + 1 GB persistent disk for the SQLite file).
Note: a free Render instance has no persistent disk, so the database would reset on every restart/deploy.

**Frontend → Vercel:** Import this repo. In `vercel.json` replace `YOUR-RENDER-SERVICE` with your Render hostname.
Vercel serves `static/` and proxies `/api` and `/invoice` to Render, so the browser stays same-origin and login cookies just work.
