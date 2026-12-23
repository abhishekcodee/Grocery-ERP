"""Grocery ERP - multi-shop (multi-tenant) Flask + SQLite. Run: python app.py  ->  http://localhost:5000
Every shop has its own SQLite database file; a separate master database lists the shops and the platform admins.
Platform admin signs in without a shop code; shop users sign in with their shop code."""
import json
import math
import os
import re
import secrets
import sqlite3
import tempfile
import time
from datetime import datetime, timedelta

from flask import (Flask, abort, g, jsonify, render_template_string, request,
                   send_file, send_from_directory, session)
from markupsafe import Markup
from werkzeug.security import check_password_hash, generate_password_hash

# Bills, reports and "today" follow the shop's clock, not the server's (cloud servers run on UTC).
# IST-5:30 is India time in POSIX notation; it needs no time zone files. Another country: set APP_TZ, e.g. Asia/Dubai.
os.environ["TZ"] = os.environ.get("APP_TZ") or "IST-5:30"
if hasattr(time, "tzset"):  # not on Windows, where the computer's own clock is used
    time.tzset()

BASE = os.path.dirname(os.path.abspath(__file__))
LEGACY_DB = os.environ.get("ERP_DB", os.path.join(BASE, "grocery.db"))  # single-shop database from earlier versions
DATA_DIR = os.environ.get("DATA_DIR") or (os.path.dirname(os.environ["ERP_DB"]) if os.environ.get("ERP_DB") else os.path.join(BASE, "data"))
SHOPS_DIR = os.path.join(DATA_DIR, "shops")
MASTER_DB = os.path.join(DATA_DIR, "master.db")
os.makedirs(SHOPS_DIR, exist_ok=True)
# Platform admin created on first start. Override with SUPERADMIN_USERNAME / SUPERADMIN_PASSWORD env vars;
# only a hash of the default password is kept in the code. Change it after the first sign-in.
SUPERADMIN_USERNAME = os.environ.get("SUPERADMIN_USERNAME", "amanupadhyay2030@gmail.com").strip().lower()
SUPERADMIN_DEFAULT_HASH = "pbkdf2:sha256:600000$1BxMTxM23idYw6m4$5bb3206ec0ced58a7fb8ce10c26b32fdbc4b55e9a26bb2162994ded81a49feb6"

app = Flask(__name__, static_folder=os.path.join(BASE, "static"), static_url_path="/static")


def _secret():
    if os.environ.get("SECRET_KEY"):
        return os.environ["SECRET_KEY"]
    p = os.path.join(DATA_DIR, ".secret")  # kept next to the databases so it survives redeploys
    if not os.path.exists(p):
        with open(p, "w") as f:
            f.write(secrets.token_hex(32))
    with open(p) as f:
        return f.read().strip()


app.secret_key = _secret()
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SESSION_COOKIE_SECURE"] = bool(os.environ.get("RENDER") or os.environ.get("COOKIE_SECURE"))  # https-only cookie in production
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["PERMANENT_SESSION_LIFETIME"] = timedelta(days=7)

SCHEMA = """
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
  name TEXT DEFAULT '', role TEXT DEFAULT 'admin', active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS products(
  id INTEGER PRIMARY KEY, sku TEXT UNIQUE, barcode TEXT, name TEXT NOT NULL, category TEXT DEFAULT '',
  unit TEXT DEFAULT 'pcs', mrp REAL DEFAULT 0, cost REAL DEFAULT 0, price REAL NOT NULL DEFAULT 0,
  gst REAL DEFAULT 0, stock REAL DEFAULT 0, reorder REAL DEFAULT 0, expiry TEXT DEFAULT '', active INTEGER DEFAULT 1,
  hsn TEXT DEFAULT '', brand TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS suppliers(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT DEFAULT '', email TEXT DEFAULT '',
  address TEXT DEFAULT '', gstin TEXT DEFAULT '', balance REAL DEFAULT 0, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS customers(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT DEFAULT '',
  address TEXT DEFAULT '', balance REAL DEFAULT 0, active INTEGER DEFAULT 1,
  email TEXT DEFAULT '', gstin TEXT DEFAULT '', credit_limit REAL DEFAULT 0, points REAL DEFAULT 0);
CREATE TABLE IF NOT EXISTS purchases(id INTEGER PRIMARY KEY, bill_no TEXT, supplier_id INTEGER, date TEXT,
  total REAL, paid REAL, note TEXT DEFAULT '', paid_mode TEXT DEFAULT 'cash', po_id INTEGER, user_id INTEGER, created_at TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS purchase_items(id INTEGER PRIMARY KEY, purchase_id INTEGER, product_id INTEGER,
  qty REAL, cost REAL, expiry TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS sales(id INTEGER PRIMARY KEY, invoice_no TEXT, date TEXT, customer_id INTEGER,
  subtotal REAL, discount REAL, taxable REAL, gst REAL, total REAL, paid REAL, payment_mode TEXT, status TEXT DEFAULT 'completed',
  user_id INTEGER, round_off REAL DEFAULT 0, points_earned REAL DEFAULT 0, points_redeemed REAL DEFAULT 0,
  points_value REAL DEFAULT 0, cancelled_at TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS sale_items(id INTEGER PRIMARY KEY, sale_id INTEGER, product_id INTEGER, name TEXT,
  qty REAL, price REAL, gst REAL, line_total REAL, taxable REAL, gst_amt REAL, cost REAL DEFAULT 0,
  mrp REAL DEFAULT 0, hsn TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS sale_payments(id INTEGER PRIMARY KEY, sale_id INTEGER, mode TEXT, amount REAL);
CREATE TABLE IF NOT EXISTS sale_returns(id INTEGER PRIMARY KEY, cn_no TEXT, sale_id INTEGER, date TEXT, amount REAL,
  refund_mode TEXT, reason TEXT DEFAULT '', restock INTEGER DEFAULT 1, user_id INTEGER);
CREATE TABLE IF NOT EXISTS sale_return_items(id INTEGER PRIMARY KEY, return_id INTEGER, sale_item_id INTEGER, product_id INTEGER,
  name TEXT, qty REAL, amount REAL, taxable REAL, gst_amt REAL, gst REAL, cost REAL, hsn TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS purchase_returns(id INTEGER PRIMARY KEY, dn_no TEXT, supplier_id INTEGER, purchase_id INTEGER,
  date TEXT, amount REAL, refund_mode TEXT, note TEXT DEFAULT '', user_id INTEGER);
CREATE TABLE IF NOT EXISTS purchase_return_items(id INTEGER PRIMARY KEY, return_id INTEGER, product_id INTEGER, qty REAL, cost REAL);
CREATE TABLE IF NOT EXISTS purchase_orders(id INTEGER PRIMARY KEY, supplier_id INTEGER, date TEXT, expected TEXT DEFAULT '',
  status TEXT DEFAULT 'open', note TEXT DEFAULT '', total REAL DEFAULT 0, purchase_id INTEGER, user_id INTEGER);
CREATE TABLE IF NOT EXISTS po_items(id INTEGER PRIMARY KEY, po_id INTEGER, product_id INTEGER, qty REAL, cost REAL);
CREATE TABLE IF NOT EXISTS expenses(id INTEGER PRIMARY KEY, date TEXT, category TEXT, amount REAL, mode TEXT DEFAULT 'cash',
  note TEXT DEFAULT '', user_id INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS registers(id INTEGER PRIMARY KEY, user_id INTEGER, opened_at TEXT, opening REAL,
  closed_at TEXT, counted REAL, expected REAL, note TEXT DEFAULT '', status TEXT DEFAULT 'open', closed_by INTEGER);
CREATE TABLE IF NOT EXISTS holds(id INTEGER PRIMARY KEY, label TEXT, data TEXT, user_id INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY, party_type TEXT, party_id INTEGER, date TEXT, kind TEXT,
  ref TEXT DEFAULT '', debit REAL DEFAULT 0, credit REAL DEFAULT 0, note TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, ts TEXT, user TEXT, action TEXT, detail TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS stock_log(id INTEGER PRIMARY KEY, product_id INTEGER, change REAL, reason TEXT, ref TEXT, date TEXT,
  warehouse_id INTEGER, batch_id INTEGER);
CREATE TABLE IF NOT EXISTS warehouses(id INTEGER PRIMARY KEY, name TEXT NOT NULL, code TEXT DEFAULT '', address TEXT DEFAULT '',
  is_default INTEGER DEFAULT 0, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS batches(id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL, warehouse_id INTEGER NOT NULL,
  batch_no TEXT DEFAULT '', expiry TEXT DEFAULT '', cost REAL DEFAULT 0, qty REAL DEFAULT 0, created_at TEXT);
CREATE TABLE IF NOT EXISTS sale_item_batches(id INTEGER PRIMARY KEY, sale_item_id INTEGER, batch_id INTEGER, qty REAL, returned REAL DEFAULT 0);
CREATE TABLE IF NOT EXISTS transfers(id INTEGER PRIMARY KEY, from_wid INTEGER, to_wid INTEGER, date TEXT, note TEXT DEFAULT '', user_id INTEGER);
CREATE TABLE IF NOT EXISTS transfer_items(id INTEGER PRIMARY KEY, transfer_id INTEGER, product_id INTEGER, batch_no TEXT DEFAULT '',
  expiry TEXT DEFAULT '', qty REAL, cost REAL);
CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY, party_type TEXT, party_id INTEGER, amount REAL, mode TEXT, date TEXT,
  note TEXT DEFAULT '', user_id INTEGER);
"""

INDEXES = """
CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(date);
CREATE INDEX IF NOT EXISTS idx_sales_customer ON sales(customer_id);
CREATE INDEX IF NOT EXISTS idx_items_sale ON sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
CREATE INDEX IF NOT EXISTS idx_salepay_sale ON sale_payments(sale_id);
CREATE INDEX IF NOT EXISTS idx_sri_item ON sale_return_items(sale_item_id);
CREATE INDEX IF NOT EXISTS idx_ledger_party ON ledger(party_type, party_id);
CREATE INDEX IF NOT EXISTS idx_batches_pw ON batches(product_id, warehouse_id);
CREATE INDEX IF NOT EXISTS idx_sib_item ON sale_item_batches(sale_item_id);
"""

# columns added after the first release; added to existing databases on start-up
MIGRATE_COLS = {
    "users": [("name", "TEXT DEFAULT ''"), ("role", "TEXT DEFAULT 'admin'"), ("active", "INTEGER DEFAULT 1")],
    "products": [("hsn", "TEXT DEFAULT ''"), ("brand", "TEXT DEFAULT ''")],
    "customers": [("email", "TEXT DEFAULT ''"), ("gstin", "TEXT DEFAULT ''"), ("credit_limit", "REAL DEFAULT 0"), ("points", "REAL DEFAULT 0")],
    "purchases": [("paid_mode", "TEXT DEFAULT 'cash'"), ("po_id", "INTEGER"), ("user_id", "INTEGER"), ("created_at", "TEXT DEFAULT ''")],
    "sales": [("user_id", "INTEGER"), ("round_off", "REAL DEFAULT 0"), ("points_earned", "REAL DEFAULT 0"),
              ("points_redeemed", "REAL DEFAULT 0"), ("points_value", "REAL DEFAULT 0"), ("cancelled_at", "TEXT DEFAULT ''")],
    "sale_items": [("mrp", "REAL DEFAULT 0"), ("hsn", "TEXT DEFAULT ''")],
    "payments": [("user_id", "INTEGER")],
    "stock_log": [("warehouse_id", "INTEGER"), ("batch_id", "INTEGER")],
    "purchase_items": [("batch_no", "TEXT DEFAULT ''")],
}
for _t in ("sales", "purchases", "purchase_returns"):
    MIGRATE_COLS.setdefault(_t, []).append(("warehouse_id", "INTEGER"))

DEFAULT_SETTINGS = {"shop_name": "My Grocery Store", "shop_address": "Main Market Road", "shop_phone": "",
                    "shop_gstin": "", "invoice_footer": "Thank you! Visit again.", "round_off": "1",
                    "loyalty_enabled": "1", "loyalty_earn_per": "100", "loyalty_point_value": "1",
                    "simple_mode": "1"}  # 1 = hide extra features (godowns, batches, supplier orders, more reports)
SETTING_KEYS = tuple(DEFAULT_SETTINGS)
ROLES = {"cashier": 1, "manager": 2, "admin": 3}
EXPENSE_CATEGORIES = ["Rent", "Electricity", "Salary", "Transport", "Packaging", "Maintenance", "Tea / Snacks", "Internet / Phone", "Other"]


# ---------------------------------------------------------------- db helpers
_READY = set()  # shop databases already created/migrated by this process


def _connect(path):
    c = sqlite3.connect(path, timeout=30, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    return c


def db():
    """Connection to the current shop's own database (never shared between shops)."""
    if "db" not in g:
        path = getattr(g, "dbpath", None)
        if not path:
            raise ApiError("No shop selected", 400)
        if path not in _READY:
            init_db(path)
            _READY.add(path)
        g.db = _connect(path)
    return g.db


def mdb():
    """Connection to the master database (shops + platform admins)."""
    if "mdb" not in g:
        g.mdb = _connect(MASTER_DB)
    return g.mdb


def mone(sql, args=()):
    r = mdb().execute(sql, args).fetchone()
    return dict(r) if r else None


def mrows(sql, args=()):
    return [dict(r) for r in mdb().execute(sql, args).fetchall()]


def shop_path(shop):
    f = shop["db_file"]
    return f if os.path.isabs(f) else os.path.join(SHOPS_DIR, f)


@app.teardown_appcontext
def close_db(_):
    for k in ("db", "mdb"):
        d = g.pop(k, None)
        if d is not None:
            d.close()


def rows(sql, args=()):
    return [dict(r) for r in db().execute(sql, args).fetchall()]


def one(sql, args=()):
    r = db().execute(sql, args).fetchone()
    return dict(r) if r else None


def val(sql, args=()):
    r = db().execute(sql, args).fetchone()
    return (r[0] if r[0] is not None else 0) if r else 0


def now():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def today():
    return datetime.now().strftime("%Y-%m-%d")


def r2(x):
    return round(float(x) + 1e-9, 2)


def num(v, default=0.0):
    try:
        if v in (None, ""):
            return default
        return float(v)
    except (TypeError, ValueError):
        raise ApiError("Invalid number: %r" % (v,))


def body():
    return request.get_json(silent=True) or {}


def cfg():
    s = dict(DEFAULT_SETTINGS)
    s.update({r["key"]: r["value"] for r in rows("SELECT * FROM settings")})
    return s


def uid():
    return g.user["id"] if getattr(g, "user", None) else None


class ApiError(Exception):
    def __init__(self, msg, code=400):
        super().__init__(msg)
        self.msg, self.code = msg, code


@app.errorhandler(ApiError)
def api_error(e):
    return jsonify(error=e.msg), e.code


@app.errorhandler(sqlite3.IntegrityError)
def integrity(e):
    msg = "Duplicate or invalid data"
    if "products.sku" in str(e):
        msg = "SKU already exists"
    if "users.username" in str(e):
        msg = "Username already exists"
    return jsonify(error=msg), 400


@app.errorhandler(404)
def nf(e):
    if request.path.startswith("/api/"):
        return jsonify(error="Not found"), 404
    return e


class Tx:
    """BEGIN IMMEDIATE ... COMMIT/ROLLBACK context manager."""
    def __enter__(self):
        db().execute("BEGIN IMMEDIATE")

    def __exit__(self, et, ev, tb):
        db().execute("ROLLBACK" if et else "COMMIT")
        return False


def audit(action, detail=""):
    user = g.user["username"] if getattr(g, "user", None) else ""
    db().execute("INSERT INTO audit(ts,user,action,detail) VALUES(?,?,?,?)", (now(), user, action, str(detail)[:500]))


def log_stock(pid, change, reason, ref="", wid=None, bid=None):
    db().execute("INSERT INTO stock_log(product_id,change,reason,ref,date,warehouse_id,batch_id) VALUES(?,?,?,?,?,?,?)",
                 (pid, change, reason, ref, now(), wid, bid))


# ---- godown / batch stock. products.stock and products.expiry are kept as totals derived from batches.
def default_wid():
    w = one("SELECT id FROM warehouses WHERE active=1 ORDER BY is_default DESC, id LIMIT 1")
    if not w:
        raise ApiError("No active godown - add one under Godowns")
    return w["id"]


def get_wid(v):
    if v in (None, "", 0, "0"):
        return default_wid()
    w = one("SELECT id FROM warehouses WHERE id=? AND active=1", (v,))
    if not w:
        raise ApiError("Godown not found")
    return w["id"]


def wh_name(wid):
    w = one("SELECT name FROM warehouses WHERE id=?", (wid,))
    return w["name"] if w else "?"


def wstock(pid, wid):
    return val("SELECT SUM(qty) FROM batches WHERE product_id=? AND warehouse_id=?", (pid, wid))


def refresh_product(pid):
    db().execute("""UPDATE products SET stock=ROUND((SELECT COALESCE(SUM(qty),0) FROM batches WHERE product_id=?),3),
                    expiry=COALESCE((SELECT MIN(expiry) FROM batches WHERE product_id=? AND qty>0.0000001 AND expiry<>''),'')
                    WHERE id=?""", (pid, pid, pid))


def find_batch(pid, wid, batch_no):
    """Batch by number in a godown (for supplier returns / transfers). Empty batch_no means automatic (FEFO)."""
    batch_no = str(batch_no or "").strip()
    if not batch_no:
        return None
    b = one("SELECT * FROM batches WHERE product_id=? AND warehouse_id=? AND batch_no=? AND qty>0 ORDER BY expiry, id LIMIT 1",
            (pid, wid, batch_no))
    if not b:
        raise ApiError("Batch %s not found in %s" % (batch_no, wh_name(wid)))
    return b["id"]


def add_stock(pid, wid, qty, reason, ref="", batch_no="", expiry="", cost=None, batch_id=None):
    """Put stock into a batch (existing batch_id, or matched/created by batch_no + expiry). Returns the batch id."""
    if qty <= 0:
        return None
    if batch_id:
        b = one("SELECT * FROM batches WHERE id=? AND product_id=?", (batch_id, pid))
        if not b:
            raise ApiError("Batch not found")
        wid = b["warehouse_id"]
    else:
        batch_no, expiry = str(batch_no or "").strip(), str(expiry or "").strip()
        b = one("SELECT * FROM batches WHERE product_id=? AND warehouse_id=? AND batch_no=? AND expiry=? ORDER BY id LIMIT 1",
                (pid, wid, batch_no, expiry))
    if b:
        if cost is not None and b["qty"] + qty > 0:  # weighted average cost inside a batch
            db().execute("UPDATE batches SET cost=ROUND((MAX(qty,0)*cost + ?*?)/(MAX(qty,0)+?),4) WHERE id=?", (qty, cost, qty, b["id"]))
        db().execute("UPDATE batches SET qty=ROUND(qty+?,6) WHERE id=?", (qty, b["id"]))
        bid = b["id"]
    else:
        if cost is None:
            cost = val("SELECT cost FROM products WHERE id=?", (pid,))
        bid = db().execute("INSERT INTO batches(product_id,warehouse_id,batch_no,expiry,cost,qty,created_at) VALUES(?,?,?,?,?,?,?)",
                           (pid, wid, batch_no, expiry, cost, qty, now())).lastrowid
    log_stock(pid, qty, reason, ref, wid, bid)
    refresh_product(pid)
    return bid


def take_stock(pid, wid, qty, reason, ref="", batch_id=None):
    """Remove stock from a godown, first-expiry-first-out (batches without expiry last, then oldest).
    Returns [(batch_id, qty, cost)]."""
    if qty <= 0:
        return []
    if batch_id:
        bl = rows("SELECT * FROM batches WHERE id=? AND product_id=? AND qty>0", (batch_id, pid))
        if bl:
            wid = bl[0]["warehouse_id"]
    else:
        bl = rows("""SELECT * FROM batches WHERE product_id=? AND warehouse_id=? AND qty>0.0000001
                     ORDER BY CASE WHEN expiry='' THEN 1 ELSE 0 END, expiry, id""", (pid, wid))
    have = sum(b["qty"] for b in bl)
    if qty > have + 1e-9:
        p = one("SELECT name, unit FROM products WHERE id=?", (pid,)) or {"name": "item", "unit": ""}
        raise ApiError("Not enough stock of %s in %s%s (available %g %s)" % (
            p["name"], wh_name(wid), " batch " + (bl[0]["batch_no"] or "-") if batch_id and bl else "", round(have, 3), p["unit"]))
    left, out = qty, []
    for b in bl:
        t = min(b["qty"], left)
        if t <= 1e-12:
            continue
        db().execute("UPDATE batches SET qty=ROUND(qty-?,6) WHERE id=?", (t, b["id"]))
        log_stock(pid, -t, reason, ref, wid, b["id"])
        out.append((b["id"], t, b["cost"]))
        left -= t
        if left <= 1e-9:
            break
    refresh_product(pid)
    return out


def party_post(ptype, pid, delta, kind, ref="", note=""):
    """Change a customer's / supplier's balance and write the matching ledger line.
    delta > 0: they owe us more (customers) / we owe them more (suppliers)."""
    delta = r2(delta)
    if abs(delta) < 0.005:
        return
    db().execute("UPDATE %s SET balance=ROUND(balance+?,2) WHERE id=?" % ptype, (delta, pid))
    db().execute("INSERT INTO ledger(party_type,party_id,date,kind,ref,debit,credit,note) VALUES(?,?,?,?,?,?,?,?)",
                 (ptype, pid, now(), kind, ref, delta if delta > 0 else 0, -delta if delta < 0 else 0, note))


# ---------------------------------------------------------------- schema / migration / seed
def init_db(path, admin=None, shop_name=None, sample=False):
    """Create or upgrade one shop's database. admin=(username, password) for a brand-new shop."""
    c = sqlite3.connect(path, isolation_level=None)
    c.executescript(SCHEMA)
    for table, cols in MIGRATE_COLS.items():
        have = {r[1] for r in c.execute("PRAGMA table_info(%s)" % table)}
        for name, decl in cols:
            if name not in have:
                c.execute("ALTER TABLE %s ADD COLUMN %s %s" % (table, name, decl))
    c.executescript(INDEXES)
    fresh = not c.execute("SELECT 1 FROM users").fetchone()
    if fresh:
        un, pw = admin or ("admin", "admin123")
        c.execute("INSERT INTO users(username,password_hash,name,role) VALUES(?,?,?,?)",
                  (un, generate_password_hash(pw), "Owner", "admin"))
        if shop_name:
            c.execute("INSERT OR REPLACE INTO settings VALUES('shop_name',?)", (shop_name,))
    for k, v in DEFAULT_SETTINGS.items():
        c.execute("INSERT OR IGNORE INTO settings VALUES(?,?)", (k, v))
    ts = now()
    if not c.execute("SELECT 1 FROM settings WHERE key='migrated_v2'").fetchone():
        # opening ledger lines for balances that existed before the ledger, payment rows for old sales
        for t in ("customers", "suppliers"):
            for pid, bal in c.execute("SELECT id,balance FROM %s WHERE ABS(balance)>0.005" % t).fetchall():
                c.execute("INSERT INTO ledger(party_type,party_id,date,kind,ref,debit,credit,note) VALUES(?,?,?,?,?,?,?,?)",
                          (t, pid, ts, "Opening balance", "", bal if bal > 0 else 0, -bal if bal < 0 else 0, "Carried forward"))
        c.execute("""INSERT INTO sale_payments(sale_id,mode,amount)
                     SELECT id, CASE WHEN payment_mode='credit' THEN 'cash' ELSE payment_mode END, paid FROM sales
                     WHERE paid>0 AND id NOT IN (SELECT sale_id FROM sale_payments)""")
        c.execute("UPDATE purchases SET created_at=date||' 00:00:00' WHERE created_at='' OR created_at IS NULL")
        c.execute("INSERT OR REPLACE INTO settings VALUES('migrated_v2','1')")
    if fresh and (sample or not admin):
        seed(c)
    if not c.execute("SELECT 1 FROM warehouses").fetchone():
        c.execute("INSERT INTO warehouses(name,code,is_default) VALUES('Main Store','MAIN',1)")
    if not c.execute("SELECT 1 FROM settings WHERE key='migrated_v3'").fetchone():
        # move existing stock into an OPENING batch in the default godown
        wid = c.execute("SELECT id FROM warehouses WHERE is_default=1 ORDER BY id LIMIT 1").fetchone()[0]
        c.execute("""INSERT INTO batches(product_id,warehouse_id,batch_no,expiry,cost,qty,created_at)
                     SELECT id, ?, 'OPENING', COALESCE(expiry,''), cost, stock, ? FROM products
                     WHERE stock>0 AND id NOT IN (SELECT product_id FROM batches)""", (wid, ts))
        c.execute("UPDATE stock_log SET warehouse_id=? WHERE warehouse_id IS NULL", (wid,))
        c.execute("INSERT OR REPLACE INTO settings VALUES('migrated_v3','1')")
    c.close()


MASTER_SCHEMA = """
CREATE TABLE IF NOT EXISTS shops(id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL, owner_name TEXT DEFAULT '',
  phone TEXT DEFAULT '', email TEXT DEFAULT '', city TEXT DEFAULT '', db_file TEXT NOT NULL, status TEXT DEFAULT 'active',
  expires_on TEXT DEFAULT '', notes TEXT DEFAULT '', created_at TEXT);
CREATE TABLE IF NOT EXISTS super_admins(id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, name TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS platform_audit(id INTEGER PRIMARY KEY, ts TEXT, user TEXT, action TEXT, detail TEXT DEFAULT '');
"""


def init_master():
    c = sqlite3.connect(MASTER_DB, isolation_level=None)
    c.executescript(MASTER_SCHEMA)
    if not c.execute("SELECT 1 FROM super_admins").fetchone():
        pw = os.environ.get("SUPERADMIN_PASSWORD")
        c.execute("INSERT INTO super_admins(username,password_hash,name) VALUES(?,?,?)",
                  (SUPERADMIN_USERNAME, generate_password_hash(pw) if pw else SUPERADMIN_DEFAULT_HASH, "Platform admin"))
    # a single-shop database from an earlier version becomes the shop "main"
    if not c.execute("SELECT 1 FROM shops").fetchone() and os.path.exists(LEGACY_DB):
        try:
            lc = sqlite3.connect(LEGACY_DB)
            name = (lc.execute("SELECT value FROM settings WHERE key='shop_name'").fetchone() or ["My Grocery Store"])[0]
            lc.close()
            c.execute("INSERT INTO shops(slug,name,db_file,created_at) VALUES('main',?,?,?)", (name, os.path.abspath(LEGACY_DB), now()))
        except sqlite3.Error:
            pass
    c.close()


def seed(c):
    sup = [("Fresh Farms Wholesale", "9876500001", "", "Market Yard", "", 0),
           ("Daily Needs Distributors", "9876500002", "", "Industrial Area", "", 0)]
    for s in sup:
        c.execute("INSERT INTO suppliers(name,phone,email,address,gstin,balance) VALUES(?,?,?,?,?,?)", s)
    c.execute("INSERT INTO customers(name,phone,address,credit_limit) VALUES('Sample Customer','9999900000','Near Temple',5000)")
    items = [  # sku, barcode, name, cat, unit, mrp, cost, price, gst, stock, reorder, hsn
        ("RICE5", "8901001", "Basmati Rice 5kg", "Staples", "pack", 620, 520, 580, 5, 40, 10, "1006"),
        ("ATTA5", "8901002", "Whole Wheat Atta 5kg", "Staples", "pack", 270, 225, 250, 0, 60, 15, "1101"),
        ("SUGAR1", "8901003", "Sugar 1kg", "Staples", "kg", 50, 42, 48, 5, 80, 20, "1701"),
        ("SALT1", "8901004", "Iodised Salt 1kg", "Staples", "pack", 28, 21, 26, 0, 70, 20, "2501"),
        ("DAL1", "8901005", "Toor Dal 1kg", "Pulses", "kg", 170, 138, 160, 0, 45, 15, "0713"),
        ("MOONG1", "8901006", "Moong Dal 1kg", "Pulses", "kg", 140, 112, 130, 0, 30, 10, "0713"),
        ("OIL1", "8901007", "Sunflower Oil 1L", "Oils", "l", 160, 135, 150, 5, 50, 15, "1512"),
        ("GHEE500", "8901008", "Cow Ghee 500ml", "Dairy", "pack", 340, 285, 320, 12, 25, 8, "0405"),
        ("MILK500", "8901009", "Toned Milk 500ml", "Dairy", "pack", 28, 25, 27, 0, 100, 30, "0401"),
        ("CURD400", "8901010", "Curd 400g", "Dairy", "pack", 35, 29, 33, 5, 40, 12, "0403"),
        ("BUTTER100", "8901011", "Salted Butter 100g", "Dairy", "pack", 58, 50, 56, 12, 35, 10, "0405"),
        ("BREAD", "8901012", "Sandwich Bread", "Bakery", "pack", 45, 37, 42, 0, 30, 10, "1905"),
        ("TEA250", "8901013", "Tea Powder 250g", "Beverages", "pack", 130, 105, 122, 5, 40, 10, "0902"),
        ("COFFEE50", "8901014", "Instant Coffee 50g", "Beverages", "pack", 165, 135, 155, 18, 20, 6, "2101"),
        ("BISC", "8901015", "Glucose Biscuits", "Snacks", "pack", 10, 8, 10, 18, 150, 40, "1905"),
        ("CHIPS", "8901016", "Potato Chips 52g", "Snacks", "pack", 20, 16, 20, 12, 90, 25, "2005"),
        ("NOODLE", "8901017", "Instant Noodles", "Snacks", "pack", 14, 11, 14, 12, 120, 30, "1902"),
        ("SOAP", "8901018", "Bath Soap 100g", "Personal Care", "pcs", 45, 36, 42, 18, 60, 20, "3401"),
        ("TOOTH", "8901019", "Toothpaste 100g", "Personal Care", "pcs", 75, 60, 70, 18, 45, 15, "3306"),
        ("DETER1", "8901020", "Detergent Powder 1kg", "Household", "pack", 120, 95, 112, 18, 35, 10, "3402"),
        ("ONION", "", "Onion", "Vegetables", "kg", 40, 28, 36, 0, 60, 20, "0703"),
        ("POTATO", "", "Potato", "Vegetables", "kg", 30, 20, 28, 0, 80, 25, "0701"),
        ("TOMATO", "", "Tomato", "Vegetables", "kg", 50, 32, 44, 0, 8, 15, "0702"),
        ("BANANA", "", "Banana", "Fruits", "kg", 60, 40, 55, 0, 25, 8, "0803"),
        ("EGGS6", "8901025", "Eggs (6 pcs)", "Dairy", "pack", 55, 46, 52, 0, 40, 12, "0407"),
    ]
    ts = now()
    for sku, bc, name, cat, unit, mrp, cost, price, gst, stock, reorder, hsn in items:
        cur = c.execute("INSERT INTO products(sku,barcode,name,category,unit,mrp,cost,price,gst,stock,reorder,hsn) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                        (sku, bc, name, cat, unit, mrp, cost, price, gst, stock, reorder, hsn))
        c.execute("INSERT INTO stock_log(product_id,change,reason,ref,date) VALUES(?,?,?,?,?)",
                  (cur.lastrowid, stock, "Opening stock", "", ts))


# ---------------------------------------------------------------- auth & roles
# what a cashier may do; managers may do everything except ADMIN_ONLY; admins everything
CASHIER_RULES = [
    ("GET", r"^/api/(me|products|settings|warehouses|customers|customers/\d+/(statement|payments)|sales|sales/\d+|register|holds)$"),
    ("POST", r"^/api/(logout|change-password|customers|customers/\d+/payment|sales|holds|register/(open|close))$"),
    ("DELETE", r"^/api/holds/\d+$"),
    ("GET", r"^/(invoice|print/(invoice|credit-note))/"),
]
ADMIN_ONLY = [("*", r"^/api/(users|backup|audit)"), ("PUT", r"^/api/settings$")]
PUBLIC = ("/api/login", "/api/health")


def _match(rules, method, path):
    return any((m == "*" or m == method) and re.search(p, path) for m, p in rules)


def shop_block(shop):
    """Why a shop may not be used right now, or None."""
    if not shop or shop["status"] == "deleted":
        return "Shop not found"
    if shop["status"] != "active":
        return "This shop's access is paused. Please contact the platform admin."
    if shop["expires_on"] and shop["expires_on"] < today():
        return "This shop's subscription expired on %s. Please contact the platform admin." % shop["expires_on"]
    return None


def _deny(p, msg, code):
    if p.startswith("/api/"):
        return jsonify(error=msg), code
    return msg, code


@app.before_request
def guard():
    p = request.path
    protected = p.startswith("/api/") or p.startswith("/invoice/") or p.startswith("/print/")
    if not protected or p in PUBLIC:
        return
    if session.get("super"):  # platform admin: only the platform console
        sa = mone("SELECT id,username,name FROM super_admins WHERE id=?", (session.get("sa_id"),))
        if not sa:
            session.clear()
            return _deny(p, "Login required", 401)
        g.super = sa
        if p.startswith("/api/platform/") or p in ("/api/me", "/api/logout"):
            return
        return _deny(p, "Platform admin cannot open a shop's data", 403)
    if p.startswith("/api/platform/"):
        return _deny(p, "Platform admin only", 403)
    shop = mone("SELECT * FROM shops WHERE slug=?", (session.get("shop"),)) if session.get("shop") else None
    why = shop_block(shop) if shop else "Login required"
    if why:
        session.clear()
        return _deny(p, why, 401 if not shop else 403)
    g.shop, g.dbpath = shop, shop_path(shop)
    u = one("SELECT id,username,name,role,active FROM users WHERE id=?", (session.get("uid"),)) if "uid" in session else None
    if not u or not u["active"]:
        session.clear()
        if p.startswith("/api/"):
            return jsonify(error="Login required"), 401
        return "Login required. Open the app and sign in first.", 401
    g.user = u
    rank = ROLES.get(u["role"], 1)
    if rank >= 3:
        return
    if _match(ADMIN_ONLY, request.method, p) or (rank < 2 and not _match(CASHIER_RULES, request.method, p)):
        if p.startswith("/api/"):
            return jsonify(error="You do not have permission for this (role: %s)" % u["role"]), 403
        return "Not allowed for your role.", 403


@app.get("/api/health")
def health():
    return jsonify(ok=True)


def paudit(action, detail=""):
    who = g.super["username"] if getattr(g, "super", None) else ""
    mdb().execute("INSERT INTO platform_audit(ts,user,action,detail) VALUES(?,?,?,?)", (now(), who, action, str(detail)[:500]))


@app.post("/api/login")
def login():
    d = body()
    code = re.sub(r"\s+", "-", str(d.get("shop", "") or "").strip().lower())
    username, password = str(d.get("username", "")).strip(), str(d.get("password", ""))
    if not code:  # platform admin
        sa = mone("SELECT * FROM super_admins WHERE username=?", (username.lower(),))
        if not sa or not check_password_hash(sa["password_hash"], password):
            raise ApiError("Wrong username or password (shop users: enter your shop code)", 401)
        session.clear()
        session.update(super=True, sa_id=sa["id"])
        session.permanent = True
        g.super = sa
        paudit("Login")
        return jsonify(platform=True, user=sa["username"], name=sa["name"])
    shop = mone("SELECT * FROM shops WHERE slug=?", (code,))
    if not shop:  # staff often type the shop name instead of its code
        squash = re.sub(r"[^a-z0-9]", "", code)
        hits = [x for x in mrows("SELECT * FROM shops WHERE status<>'deleted'")
                if squash and squash in (re.sub(r"[^a-z0-9]", "", x["slug"]), re.sub(r"[^a-z0-9]", "", x["name"].lower()))]
        shop = hits[0] if len(hits) == 1 else None
    if not shop:
        raise ApiError("Shop code \"%s\" not found. Check the code with your shop owner." % code, 401)
    why = shop_block(shop)
    if why:
        raise ApiError(why, 403 if shop and shop["status"] != "deleted" else 401)
    g.shop, g.dbpath = shop, shop_path(shop)
    u = one("SELECT * FROM users WHERE username=? COLLATE NOCASE ORDER BY (username=?) DESC, id LIMIT 1", (username, username))
    if not u or not u["active"] or not check_password_hash(u["password_hash"], password):
        raise ApiError("Wrong username or password", 401)
    session.clear()
    session.update(uid=u["id"], shop=shop["slug"])
    session.permanent = True
    g.user = u
    audit("Login")
    return jsonify(user=u["username"], role=u["role"], name=u["name"], shop=shop["slug"])


# ---------------------------------------------------------------- platform admin: shops
SLUG_RE = r"^[a-z0-9][a-z0-9-]{2,29}$"


def _shop_stats(shop):
    out = {"users": 0, "products": 0, "bills_month": 0, "sales_month": 0, "last_sale": "", "db_size_kb": 0}
    path = shop_path(shop)
    if not os.path.exists(path):
        return out
    out["db_size_kb"] = round(os.path.getsize(path) / 1024)
    try:
        c = sqlite3.connect("file:%s?mode=ro" % path, uri=True, timeout=5)
        m = today()[:7]
        out["users"] = c.execute("SELECT COUNT(*) FROM users WHERE active=1").fetchone()[0]
        out["products"] = c.execute("SELECT COUNT(*) FROM products WHERE active=1").fetchone()[0]
        n, v = c.execute("SELECT COUNT(*), COALESCE(SUM(total),0) FROM sales WHERE status='completed' AND substr(date,1,7)=?", (m,)).fetchone()
        out["bills_month"], out["sales_month"] = n, round(v, 2)
        out["last_sale"] = (c.execute("SELECT MAX(date) FROM sales").fetchone() or [""])[0] or ""
        c.close()
    except sqlite3.Error:
        pass
    return out


def _shop_or_404(i):
    shop = mone("SELECT * FROM shops WHERE id=? AND status<>'deleted'", (i,))
    if not shop:
        raise ApiError("Shop not found", 404)
    return shop


@app.get("/api/platform/shops")
def p_shops():
    out = mrows("SELECT * FROM shops WHERE status<>'deleted' ORDER BY created_at DESC, id DESC")
    for sh in out:
        sh.update(_shop_stats(sh))
        sh.pop("db_file", None)
    return jsonify(out)


def _shop_fields(d, partial=False):
    f = {}
    for k in ("name", "owner_name", "phone", "email", "city", "notes", "expires_on"):
        if k in d or not partial:
            f[k] = str(d.get(k) or "").strip()
    if "name" in f and not f["name"]:
        raise ApiError("Shop name is required")
    if f.get("expires_on") and not re.match(r"^\d{4}-\d{2}-\d{2}$", f["expires_on"]):
        raise ApiError("Expiry must be a date")
    return f


@app.post("/api/platform/shops")
def p_shop_create():
    d = body()
    f = _shop_fields(d)
    slug = str(d.get("slug") or "").strip().lower()
    un, pw = str(d.get("admin_username") or "").strip(), str(d.get("admin_password") or "")
    if not re.match(SLUG_RE, slug):
        raise ApiError("Shop code: 3-30 lowercase letters, digits or -")
    if mone("SELECT 1 FROM shops WHERE slug=?", (slug,)):
        raise ApiError("Shop code already in use")
    if not re.match(r"^[A-Za-z0-9_.@-]{3,60}$", un):
        raise ApiError("Admin username: 3-60 letters, digits, . _ - @")
    if len(pw) < 6:
        raise ApiError("Admin password must be at least 6 characters")
    fname = "%s-%s.db" % (slug, secrets.token_hex(4))
    path = os.path.join(SHOPS_DIR, fname)
    init_db(path, admin=(un, pw), shop_name=f["name"], sample=str(d.get("sample")) in ("1", "true", "True"))
    _READY.add(path)
    sid = mdb().execute("INSERT INTO shops(slug,name,owner_name,phone,email,city,notes,expires_on,db_file,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
                        (slug, f["name"], f["owner_name"], f["phone"], f["email"], f["city"], f["notes"], f["expires_on"], fname, now())).lastrowid
    paudit("Shop created", "%s (%s), admin %s" % (f["name"], slug, un))
    return jsonify(id=sid, slug=slug, admin_username=un), 201


@app.put("/api/platform/shops/<int:i>")
def p_shop_update(i):
    shop = _shop_or_404(i)
    d = body()
    f = _shop_fields(d, partial=True)
    if "status" in d:
        if d["status"] not in ("active", "suspended"):
            raise ApiError("Invalid status")
        f["status"] = d["status"]
    if f:
        mdb().execute("UPDATE shops SET %s WHERE id=?" % ",".join(k + "=?" for k in f), list(f.values()) + [i])
    paudit("Shop updated", "%s: %s" % (shop["slug"], ", ".join("%s=%s" % kv for kv in f.items() if kv[0] != "notes")))
    return jsonify(mone("SELECT * FROM shops WHERE id=?", (i,)))


@app.post("/api/platform/shops/<int:i>/reset-password")
def p_shop_reset(i):
    shop = _shop_or_404(i)
    d = body()
    pw = str(d.get("password") or "")
    if len(pw) < 6:
        raise ApiError("Password must be at least 6 characters")
    c = _connect(shop_path(shop))
    try:
        un = str(d.get("username") or "").strip()
        u = c.execute("SELECT * FROM users WHERE username=? COLLATE NOCASE", (un,)).fetchone() if un else \
            c.execute("SELECT * FROM users WHERE role='admin' AND active=1 ORDER BY id LIMIT 1").fetchone()
        if not u:
            raise ApiError("User not found in this shop")
        c.execute("UPDATE users SET password_hash=?, active=1 WHERE id=?", (generate_password_hash(pw), u["id"]))
        c.execute("INSERT INTO audit(ts,user,action,detail) VALUES(?,?,?,?)", (now(), "platform", "Password reset by platform admin", u["username"]))
    finally:
        c.close()
    paudit("Shop password reset", "%s / %s" % (shop["slug"], u["username"]))
    return jsonify(username=u["username"])


@app.get("/api/platform/shops/<int:i>/users")
def p_shop_users(i):
    shop = _shop_or_404(i)
    c = _connect(shop_path(shop))
    try:
        return jsonify([dict(r) for r in c.execute("SELECT id,username,name,role,active FROM users ORDER BY id")])
    finally:
        c.close()


@app.get("/api/platform/shops/<int:i>/backup")
def p_shop_backup(i):
    shop = _shop_or_404(i)
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    src, dst = sqlite3.connect(shop_path(shop)), sqlite3.connect(path)
    src.backup(dst)
    src.close()
    dst.close()
    paudit("Shop backup downloaded", shop["slug"])
    resp = send_file(path, as_attachment=True, download_name="%s-backup-%s.db" % (shop["slug"], datetime.now().strftime("%Y%m%d-%H%M")))
    resp.call_on_close(lambda: os.path.exists(path) and os.remove(path))
    return resp


@app.delete("/api/platform/shops/<int:i>")
def p_shop_delete(i):
    shop = _shop_or_404(i)
    if str(body().get("confirm") or "").strip().lower() != shop["slug"]:
        raise ApiError("Type the shop code to confirm")
    # the database file is kept on disk (renamed slug frees the code); nothing is merged anywhere
    mdb().execute("UPDATE shops SET status='deleted', slug=slug||'~del'||id WHERE id=?", (i,))
    paudit("Shop deleted", "%s (%s) - database file kept" % (shop["name"], shop["slug"]))
    return jsonify(ok=True)


def _sqlite_copy(src_path, dst_path):
    src, dst = sqlite3.connect(src_path), sqlite3.connect(dst_path)
    src.backup(dst)
    src.close()
    dst.close()


def _valid_shop_db(path):
    try:
        c = sqlite3.connect("file:%s?mode=ro" % path, uri=True)
        ok = c.execute("SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('users','products','sales')").fetchone()[0] == 3
        c.close()
        return ok
    except sqlite3.Error:
        return False


@app.get("/api/platform/backup-all")
def p_backup_all():
    """One zip with the master database and every shop database (restore it with /api/platform/restore-all)."""
    import zipfile
    tmp = tempfile.mkdtemp()
    zpath = os.path.join(tmp, "all.zip")
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        _sqlite_copy(MASTER_DB, os.path.join(tmp, "master.db"))
        z.write(os.path.join(tmp, "master.db"), "master.db")
        for sh in mrows("SELECT * FROM shops"):
            src = shop_path(sh)
            if os.path.exists(src):
                name = os.path.basename(sh["db_file"]) if not os.path.isabs(sh["db_file"]) else "%s-legacy.db" % sh["slug"]
                _sqlite_copy(src, os.path.join(tmp, name))
                z.write(os.path.join(tmp, name), "shops/" + name)
    paudit("Full backup downloaded")
    resp = send_file(zpath, as_attachment=True, download_name="grocery-erp-all-shops-%s.zip" % datetime.now().strftime("%Y%m%d-%H%M"))

    def _clean():
        import shutil
        shutil.rmtree(tmp, ignore_errors=True)
    resp.call_on_close(_clean)
    return resp


@app.post("/api/platform/restore-all")
def p_restore_all():
    """Restore a zip made by backup-all: master database plus every shop database. Replaces the current data."""
    import zipfile
    f = request.files.get("file")
    if not f:
        raise ApiError("Choose the backup .zip file")
    tmp = tempfile.mkdtemp(dir=DATA_DIR)
    try:
        zpath = os.path.join(tmp, "in.zip")
        f.save(zpath)
        try:
            z = zipfile.ZipFile(zpath)
        except zipfile.BadZipFile:
            raise ApiError("Not a backup zip")
        names = z.namelist()
        if "master.db" not in names:
            raise ApiError("This zip has no master.db - use a file from 'Download all shops'")
        shop_files = [n for n in names if re.match(r"^shops/[A-Za-z0-9_.-]+\.db$", n)]
        z.extract("master.db", tmp)
        for n in shop_files:
            z.extract(n, tmp)
        mpath = os.path.join(tmp, "master.db")
        try:
            mc = sqlite3.connect(mpath)
            shops = mc.execute("SELECT slug, db_file FROM shops").fetchall()
            mc.close()
        except sqlite3.Error:
            raise ApiError("master.db in the zip is not valid")
        for n in shop_files:
            if not _valid_shop_db(os.path.join(tmp, n)):
                raise ApiError("%s is not a valid shop database" % n)
        g.pop("mdb").close() if "mdb" in g else None
        mc = sqlite3.connect(mpath)
        for slug, dbf in shops:  # legacy shops pointed at an absolute path: point them at the restored copy
            if os.path.isabs(dbf):
                mc.execute("UPDATE shops SET db_file=? WHERE slug=?", ("%s-legacy.db" % slug, slug))
        mc.commit()
        mc.close()
        import shutil
        for n in shop_files:  # copy, not rename: the temp folder can be on another disk than DATA_DIR
            shutil.copyfile(os.path.join(tmp, n), os.path.join(SHOPS_DIR, os.path.basename(n)))
        _sqlite_copy(mpath, MASTER_DB)
        _READY.clear()
        init_master()
        paudit("Full restore", "%d shops, %d database files" % (len(shops), len(shop_files)))
        return jsonify(shops=len(shops), files=len(shop_files))
    finally:
        import shutil
        shutil.rmtree(tmp, ignore_errors=True)


@app.post("/api/platform/shops/<int:i>/restore")
def p_shop_restore(i):
    """Replace one shop's database with an uploaded backup (.db from 'Download backup')."""
    shop = _shop_or_404(i)
    f = request.files.get("file")
    if not f:
        raise ApiError("Choose the shop backup .db file")
    fd, tmpdb = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    try:
        f.save(tmpdb)
        if not _valid_shop_db(tmpdb):
            raise ApiError("This is not a Grocery ERP shop backup")
        _sqlite_copy(tmpdb, shop_path(shop))
        _READY.discard(shop_path(shop))
    finally:
        os.path.exists(tmpdb) and os.remove(tmpdb)
    paudit("Shop restored from backup", shop["slug"])
    return jsonify(ok=True)


@app.get("/api/platform/audit")
def p_audit():
    return jsonify(mrows("SELECT * FROM platform_audit ORDER BY id DESC LIMIT 500"))


@app.post("/api/platform/password")
def p_password():
    d = body()
    sa = mone("SELECT * FROM super_admins WHERE id=?", (g.super["id"],))
    if not check_password_hash(sa["password_hash"], str(d.get("old", ""))):
        raise ApiError("Current password is wrong")
    if len(str(d.get("new", ""))) < 8:
        raise ApiError("New password must be at least 8 characters")
    mdb().execute("UPDATE super_admins SET password_hash=? WHERE id=?", (generate_password_hash(str(d["new"])), sa["id"]))
    paudit("Platform password changed")
    return jsonify(ok=True)


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@app.get("/api/me")
def me():
    if getattr(g, "super", None):
        return jsonify(platform=True, user=g.super["username"], name=g.super["name"], role="platform")
    return jsonify(user=g.user["username"], role=g.user["role"], name=g.user["name"], id=g.user["id"],
                   shop={"code": g.shop["slug"], "name": g.shop["name"], "expires_on": g.shop["expires_on"]})


@app.post("/api/change-password")
def change_password():
    d = body()
    u = one("SELECT * FROM users WHERE id=?", (uid(),))
    if not check_password_hash(u["password_hash"], str(d.get("old", ""))):
        raise ApiError("Current password is wrong")
    if len(str(d.get("new", ""))) < 6:
        raise ApiError("New password must be at least 6 characters")
    db().execute("UPDATE users SET password_hash=? WHERE id=?", (generate_password_hash(d["new"]), u["id"]))
    audit("Password changed")
    return jsonify(ok=True)


@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


# ---------------------------------------------------------------- users (admin)
@app.get("/api/users")
def users_list():
    return jsonify(rows("SELECT id,username,name,role,active FROM users ORDER BY id"))


def _admins_left(excluding):
    return val("SELECT COUNT(*) FROM users WHERE role='admin' AND active=1 AND id<>?", (excluding,))


@app.post("/api/users")
def users_create():
    d = body()
    username = str(d.get("username", "")).strip()
    role = str(d.get("role", "cashier"))
    if not re.match(r"^[A-Za-z0-9_.-]{3,30}$", username):
        raise ApiError("Username: 3-30 letters, digits, . _ -")
    if role not in ROLES:
        raise ApiError("Invalid role")
    if len(str(d.get("password", ""))) < 6:
        raise ApiError("Password must be at least 6 characters")
    if one("SELECT 1 FROM users WHERE username=? COLLATE NOCASE", (username,)):
        raise ApiError("Username already exists")
    cur = db().execute("INSERT INTO users(username,password_hash,name,role) VALUES(?,?,?,?)",
                       (username, generate_password_hash(str(d["password"])), str(d.get("name", "")).strip(), role))
    audit("User created", "%s (%s)" % (username, role))
    return jsonify(one("SELECT id,username,name,role,active FROM users WHERE id=?", (cur.lastrowid,))), 201


@app.put("/api/users/<int:i>")
def users_update(i):
    d = body()
    u = one("SELECT * FROM users WHERE id=?", (i,))
    if not u:
        raise ApiError("User not found", 404)
    role = str(d.get("role", u["role"]))
    active = 1 if str(d.get("active", u["active"])) in ("1", "true", "True") else 0
    if role not in ROLES:
        raise ApiError("Invalid role")
    if i == uid() and (not active or role != "admin"):
        raise ApiError("You cannot deactivate or demote yourself")
    if u["role"] == "admin" and (role != "admin" or not active) and not _admins_left(i):
        raise ApiError("At least one active admin is required")
    db().execute("UPDATE users SET name=?, role=?, active=? WHERE id=?", (str(d.get("name", u["name"])).strip(), role, active, i))
    if d.get("password"):
        if len(str(d["password"])) < 6:
            raise ApiError("Password must be at least 6 characters")
        db().execute("UPDATE users SET password_hash=? WHERE id=?", (generate_password_hash(str(d["password"])), i))
    audit("User updated", "%s role=%s active=%s%s" % (u["username"], role, active, " (password reset)" if d.get("password") else ""))
    return jsonify(one("SELECT id,username,name,role,active FROM users WHERE id=?", (i,)))


@app.get("/api/audit")
def audit_list():
    q = request.args.get("q", "").strip()
    sql, args = "SELECT * FROM audit", []
    if q:
        sql += " WHERE user LIKE ? OR action LIKE ? OR detail LIKE ?"
        args = ["%" + q + "%"] * 3
    return jsonify(rows(sql + " ORDER BY id DESC LIMIT 500", args))


@app.get("/api/backup")
def backup():
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    dst = sqlite3.connect(path)
    db().backup(dst)
    dst.close()
    audit("Backup downloaded")
    resp = send_file(path, as_attachment=True, download_name="grocery-backup-%s.db" % datetime.now().strftime("%Y%m%d-%H%M"))
    resp.call_on_close(lambda: os.path.exists(path) and os.remove(path))
    return resp


# ---------------------------------------------------------------- settings
@app.get("/api/settings")
def get_settings():
    s = cfg()
    s.pop("migrated_v2", None)
    s.pop("migrated_v3", None)
    return jsonify(s)


@app.put("/api/settings")
def put_settings():
    d = body()
    for k in SETTING_KEYS:
        if k in d:
            v = str(d[k])
            if k in ("loyalty_earn_per", "loyalty_point_value") and num(v) < 0:
                raise ApiError("Loyalty values cannot be negative")
            db().execute("INSERT OR REPLACE INTO settings VALUES(?,?)", (k, v))
    audit("Settings updated")
    return get_settings()


# ---------------------------------------------------------------- products
def product_payload(d):
    name = str(d.get("name", "")).strip()
    if not name:
        raise ApiError("Product name is required")
    price, mrp, cost = num(d.get("price")), num(d.get("mrp")), num(d.get("cost"))
    gst = num(d.get("gst"))
    if price < 0 or mrp < 0 or cost < 0:
        raise ApiError("Prices cannot be negative")
    if not 0 <= gst <= 100:
        raise ApiError("GST % must be between 0 and 100")
    return dict(name=name, sku=str(d.get("sku", "") or "").strip() or None, barcode=str(d.get("barcode", "") or "").strip(),
                category=str(d.get("category", "") or "").strip(), unit=str(d.get("unit", "pcs") or "").strip() or "pcs",
                mrp=mrp, cost=cost, price=price, gst=gst, reorder=num(d.get("reorder")),
                expiry=str(d.get("expiry", "") or "").strip(), hsn=str(d.get("hsn", "") or "").strip(),
                brand=str(d.get("brand", "") or "").strip())


PCOLS = ["sku", "barcode", "name", "category", "unit", "mrp", "cost", "price", "gst", "reorder", "expiry", "hsn", "brand"]
PCOLS_EDIT = [c for c in PCOLS if c != "expiry"]  # expiry is derived from batches


def _product_insert(p, stock, wid=None, batch_no="OPENING"):
    cur = db().execute("INSERT INTO products(%s,stock) VALUES(%s)" % (",".join(PCOLS), ",".join("?" * (len(PCOLS) + 1))),
                       [p[c] for c in PCOLS] + [0])
    pid = cur.lastrowid
    if not p["sku"]:
        db().execute("UPDATE products SET sku=? WHERE id=?", ("P%05d" % pid, pid))
    if stock:
        add_stock(pid, wid or default_wid(), stock, "Opening stock", "", batch_no or "OPENING", p["expiry"], p["cost"])
    return pid


@app.get("/api/products")
def products_list():
    q = request.args.get("q", "").strip()
    sql, args = "SELECT * FROM products WHERE active=1", []
    if q:
        sql += " AND (name LIKE ? OR sku LIKE ? OR barcode LIKE ? OR category LIKE ? OR brand LIKE ?)"
        args += ["%" + q + "%"] * 5
    if request.args.get("low"):
        sql += " AND stock <= reorder"
    out = rows(sql + " ORDER BY name", args)
    if request.args.get("warehouse_id"):  # stock in one godown (POS, stock take)
        wid = get_wid(request.args["warehouse_id"])
        ws = {r["product_id"]: r["q"] for r in rows("SELECT product_id, ROUND(SUM(qty),3) q FROM batches WHERE warehouse_id=? GROUP BY product_id", (wid,))}
        for r in out:
            r["total_stock"], r["stock"] = r["stock"], ws.get(r["id"], 0)
    return jsonify(out)


@app.post("/api/products")
def products_create():
    d = body()
    p = product_payload(d)
    stock = num(d.get("stock"))
    if stock < 0:
        raise ApiError("Opening stock cannot be negative")
    with Tx():
        pid = _product_insert(p, stock, get_wid(d.get("warehouse_id")) if stock else None, str(d.get("batch_no") or "").strip() or "OPENING")
        audit("Product created", p["name"])
    return jsonify(one("SELECT * FROM products WHERE id=?", (pid,))), 201


@app.put("/api/products/<int:pid>")
def products_update(pid):
    old = one("SELECT * FROM products WHERE id=? AND active=1", (pid,))
    if not old:
        raise ApiError("Product not found", 404)
    p = product_payload(body())
    if not p["sku"]:
        p["sku"] = "P%05d" % pid
    db().execute("UPDATE products SET %s WHERE id=?" % ",".join(c + "=?" for c in PCOLS_EDIT), [p[c] for c in PCOLS_EDIT] + [pid])
    changes = ["%s %s→%s" % (k, old[k], p[k]) for k in ("price", "cost", "mrp", "gst") if abs(num(old[k]) - p[k]) > 1e-9]
    audit("Product updated", p["name"] + (": " + ", ".join(changes) if changes else ""))
    return jsonify(one("SELECT * FROM products WHERE id=?", (pid,)))


@app.delete("/api/products/<int:pid>")
def products_delete(pid):
    p = one("SELECT name FROM products WHERE id=?", (pid,))
    # soft delete keeps old invoices/purchases intact; free the SKU so it can be reused
    db().execute("UPDATE products SET active=0, sku=sku||'~del'||id WHERE id=?", (pid,))
    audit("Product deleted", p["name"] if p else pid)
    return jsonify(ok=True)


@app.post("/api/products/import")
def products_import():
    """Upsert by SKU. New products get the 'stock' column as opening stock; existing products keep their stock."""
    data = body().get("rows") or []
    if not data:
        raise ApiError("No rows to import")
    created = updated = 0
    errors = []
    with Tx():
        for n, r in enumerate(data, start=2):
            try:
                r = {str(k).strip().lower(): v for k, v in r.items()}
                p = product_payload(r)
                ex = one("SELECT id FROM products WHERE sku=? AND active=1", (p["sku"],)) if p["sku"] else None
                if ex:
                    db().execute("UPDATE products SET %s WHERE id=?" % ",".join(c + "=?" for c in PCOLS_EDIT), [p[c] for c in PCOLS_EDIT] + [ex["id"]])
                    updated += 1
                else:
                    stock = num(r.get("stock"))
                    if stock < 0:
                        raise ApiError("negative stock")
                    _product_insert(p, stock, None, r.get("batch_no") or "OPENING")
                    created += 1
            except (ApiError, sqlite3.IntegrityError) as e:
                errors.append("Row %d: %s" % (n, getattr(e, "msg", "duplicate SKU")))
        audit("Products imported", "%d created, %d updated, %d errors" % (created, updated, len(errors)))
    return jsonify(created=created, updated=updated, errors=errors[:50])


@app.post("/api/stock/adjust")
def stock_adjust():
    d = body()
    change = num(d.get("change"))
    if change == 0:
        raise ApiError("Change cannot be zero")
    reason = str(d.get("reason") or "Adjustment")
    with Tx():
        p = one("SELECT * FROM products WHERE id=? AND active=1", (d.get("product_id"),))
        if not p:
            raise ApiError("Product not found", 404)
        wid = get_wid(d.get("warehouse_id"))
        bid = int(num(d.get("batch_id"))) or None
        if change > 0:
            add_stock(p["id"], wid, change, reason, "", d.get("batch_no") or "", d.get("expiry") or "", None, bid)
        else:
            take_stock(p["id"], wid, -change, reason, "", bid)
        audit("Stock adjusted", "%s %+g in %s (%s)" % (p["name"], change, wh_name(wid), reason))
    return jsonify(one("SELECT * FROM products WHERE id=?", (p["id"],)))


@app.post("/api/stock/take")
def stock_take():
    """Physical stock count: set stock to the counted quantity and log the difference."""
    d = body()
    counts = d.get("counts") or []
    changed = 0
    with Tx():
        wid = get_wid(d.get("warehouse_id"))
        for c in counts:
            if c.get("counted") in (None, ""):
                continue
            counted = num(c.get("counted"))
            if counted < 0:
                raise ApiError("Counted quantity cannot be negative")
            p = one("SELECT * FROM products WHERE id=? AND active=1", (c.get("product_id"),))
            if not p:
                continue
            diff = round(counted - wstock(p["id"], wid), 3)
            if diff > 1e-9:
                add_stock(p["id"], wid, diff, "Stock take", "Count %s" % today(), "STOCK-TAKE")
            elif diff < -1e-9:
                take_stock(p["id"], wid, -diff, "Stock take", "Count %s" % today())
            if abs(diff) > 1e-9:
                changed += 1
        audit("Stock take", "%d products corrected in %s" % (changed, wh_name(wid)))
    return jsonify(changed=changed)


@app.get("/api/stock/log")
def stock_log():
    sql = """SELECT l.*, p.name, w.name warehouse, b.batch_no FROM stock_log l LEFT JOIN products p ON p.id=l.product_id
             LEFT JOIN warehouses w ON w.id=l.warehouse_id LEFT JOIN batches b ON b.id=l.batch_id WHERE 1=1"""
    args = []
    for k in ("product_id", "warehouse_id"):
        if request.args.get(k):
            sql += " AND l.%s=?" % k
            args.append(request.args[k])
    return jsonify(rows(sql + " ORDER BY l.id DESC LIMIT 500", args))


# ---------------------------------------------------------------- godowns, batches, transfers
@app.get("/api/warehouses")
def wh_list():
    return jsonify(rows("""SELECT w.*, (SELECT COUNT(DISTINCT product_id) FROM batches WHERE warehouse_id=w.id AND qty>0.0000001) items,
                           (SELECT ROUND(COALESCE(SUM(qty*cost),0),2) FROM batches WHERE warehouse_id=w.id AND qty>0) value
                           FROM warehouses w WHERE active=1 ORDER BY is_default DESC, name"""))


def _wh_payload():
    d = body()
    name = str(d.get("name", "")).strip()
    if not name:
        raise ApiError("Godown name is required")
    return d, name, str(d.get("code") or "").strip().upper(), str(d.get("address") or "").strip()


@app.post("/api/warehouses")
def wh_create():
    d, name, code, addr = _wh_payload()
    with Tx():
        wid = db().execute("INSERT INTO warehouses(name,code,address) VALUES(?,?,?)", (name, code, addr)).lastrowid
        if str(d.get("is_default")) in ("1", "true", "True"):
            db().execute("UPDATE warehouses SET is_default=CASE WHEN id=? THEN 1 ELSE 0 END", (wid,))
        audit("Godown created", name)
    return jsonify(one("SELECT * FROM warehouses WHERE id=?", (wid,))), 201


@app.put("/api/warehouses/<int:i>")
def wh_update(i):
    d, name, code, addr = _wh_payload()
    with Tx():
        if not one("SELECT 1 FROM warehouses WHERE id=? AND active=1", (i,)):
            raise ApiError("Godown not found", 404)
        db().execute("UPDATE warehouses SET name=?, code=?, address=? WHERE id=?", (name, code, addr, i))
        if str(d.get("is_default")) in ("1", "true", "True"):
            db().execute("UPDATE warehouses SET is_default=CASE WHEN id=? THEN 1 ELSE 0 END", (i,))
        audit("Godown updated", name)
    return jsonify(one("SELECT * FROM warehouses WHERE id=?", (i,)))


@app.delete("/api/warehouses/<int:i>")
def wh_delete(i):
    w = one("SELECT * FROM warehouses WHERE id=? AND active=1", (i,))
    if not w:
        raise ApiError("Godown not found", 404)
    if w["is_default"]:
        raise ApiError("Make another godown the default first")
    if val("SELECT SUM(qty) FROM batches WHERE warehouse_id=?", (i,)) > 1e-9:
        raise ApiError("Godown still has stock - transfer it out first")
    db().execute("UPDATE warehouses SET active=0 WHERE id=?", (i,))
    audit("Godown removed", w["name"])
    return jsonify(ok=True)


@app.get("/api/batches")
def batches_list():
    sql = """SELECT b.*, p.name, p.unit, p.sku, w.name warehouse,
             CASE WHEN b.expiry<>'' THEN CAST(julianday(b.expiry)-julianday('now','localtime') AS INTEGER) END days_left
             FROM batches b JOIN products p ON p.id=b.product_id AND p.active=1 JOIN warehouses w ON w.id=b.warehouse_id WHERE 1=1"""
    args = []
    if not request.args.get("all"):
        sql += " AND b.qty>0.0000001"
    for k in ("product_id", "warehouse_id"):
        if request.args.get(k):
            sql += " AND b.%s=?" % k
            args.append(request.args[k])
    if request.args.get("expiring"):
        sql += " AND b.expiry<>'' AND b.expiry<=?"
        args.append((datetime.now() + timedelta(days=int(num(request.args["expiring"])))).strftime("%Y-%m-%d"))
    return jsonify(rows(sql + " ORDER BY CASE WHEN b.expiry='' THEN 1 ELSE 0 END, b.expiry, p.name LIMIT 2000", args))


@app.post("/api/stock/transfer")
def transfer_create():
    d = body()
    with Tx():
        fw, tw = get_wid(d.get("from_warehouse_id")), get_wid(d.get("to_warehouse_id"))
        if fw == tw:
            raise ApiError("Choose two different godowns")
        tid = db().execute("INSERT INTO transfers(from_wid,to_wid,date,note,user_id) VALUES(?,?,?,?,?)",
                           (fw, tw, now(), str(d.get("note") or ""), uid())).lastrowid
        ref, n = "TRF-%d" % tid, 0
        for it in d.get("items") or []:
            qty = num(it.get("qty"))
            if qty <= 0:
                continue
            p = one("SELECT id FROM products WHERE id=? AND active=1", (it.get("product_id"),))
            if not p:
                raise ApiError("Product not found")
            for bid, q, cost in take_stock(p["id"], fw, qty, "Transfer out", ref, find_batch(p["id"], fw, it.get("batch_no"))):
                b = one("SELECT batch_no, expiry FROM batches WHERE id=?", (bid,))
                add_stock(p["id"], tw, q, "Transfer in", ref, b["batch_no"], b["expiry"], cost)
                db().execute("INSERT INTO transfer_items(transfer_id,product_id,batch_no,expiry,qty,cost) VALUES(?,?,?,?,?,?)",
                             (tid, p["id"], b["batch_no"], b["expiry"], q, cost))
            n += 1
        if not n:
            raise ApiError("Add at least one item")
        audit("Stock transfer", "%s %s → %s, %d items" % (ref, wh_name(fw), wh_name(tw), n))
    return jsonify(id=tid, ref=ref), 201


@app.get("/api/stock/transfers")
def transfer_list():
    return jsonify(rows("""SELECT t.*, f.name from_name, w.name to_name, u.username,
                           (SELECT COUNT(DISTINCT product_id) FROM transfer_items WHERE transfer_id=t.id) items,
                           (SELECT ROUND(SUM(qty*cost),2) FROM transfer_items WHERE transfer_id=t.id) value
                           FROM transfers t LEFT JOIN warehouses f ON f.id=t.from_wid LEFT JOIN warehouses w ON w.id=t.to_wid
                           LEFT JOIN users u ON u.id=t.user_id ORDER BY t.id DESC LIMIT 300"""))


# ---------------------------------------------------------------- suppliers & customers
PARTY_EXTRA = {"suppliers": [("email", str), ("gstin", str)],
               "customers": [("email", str), ("gstin", str), ("credit_limit", float)]}


def party_routes(table):
    base = "/api/" + table
    extra = PARTY_EXTRA[table]
    singular = table[:-1]

    def lst():
        q = request.args.get("q", "").strip()
        sql, args = "SELECT * FROM %s WHERE active=1" % table, []
        if q:
            sql += " AND (name LIKE ? OR phone LIKE ?)"
            args = ["%" + q + "%"] * 2
        return jsonify(rows(sql + " ORDER BY name", args))

    def payload():
        d = body()
        name = str(d.get("name", "")).strip()
        if not name:
            raise ApiError("Name is required")
        vals = {"name": name, "phone": str(d.get("phone", "") or "").strip(), "address": str(d.get("address", "") or "").strip()}
        for c, t in extra:
            vals[c] = num(d.get(c)) if t is float else str(d.get(c, "") or "").strip()
            if t is float and vals[c] < 0:
                raise ApiError("%s cannot be negative" % c.replace("_", " ").title())
        return d, vals

    def create():
        d, v = payload()
        opening = r2(num(d.get("opening")))
        with Tx():
            cur = db().execute("INSERT INTO %s(%s) VALUES(%s)" % (table, ",".join(v), ",".join("?" * len(v))), list(v.values()))
            if opening:
                party_post(table, cur.lastrowid, opening, "Opening balance")
            audit(singular.title() + " created", v["name"])
        return jsonify(one("SELECT * FROM %s WHERE id=?" % table, (cur.lastrowid,))), 201

    def update(i):
        _, v = payload()
        db().execute("UPDATE %s SET %s WHERE id=?" % (table, ",".join(c + "=?" for c in v)), list(v.values()) + [i])
        return jsonify(one("SELECT * FROM %s WHERE id=?" % table, (i,)))

    def delete(i):
        p = one("SELECT name,balance FROM %s WHERE id=?" % table, (i,))
        if p and abs(p["balance"]) > 0.005:
            raise ApiError("Cannot delete: outstanding balance of %.2f" % p["balance"])
        db().execute("UPDATE %s SET active=0 WHERE id=?" % table, (i,))
        audit(singular.title() + " deleted", p["name"] if p else i)
        return jsonify(ok=True)

    def pay(i):
        d = body()
        amt = r2(num(d.get("amount")))
        mode = str(d.get("mode") or "cash")
        if amt <= 0:
            raise ApiError("Amount must be positive")
        if mode not in ("cash", "upi", "card", "bank"):
            raise ApiError("Invalid payment mode")
        with Tx():
            p = one("SELECT * FROM %s WHERE id=?" % table, (i,))
            if not p:
                raise ApiError("Not found", 404)
            if amt > p["balance"] + 0.005:
                raise ApiError("Amount exceeds outstanding balance of %.2f" % p["balance"])
            cur = db().execute("INSERT INTO payments(party_type,party_id,amount,mode,date,note,user_id) VALUES(?,?,?,?,?,?,?)",
                               (table, i, amt, mode, now(), str(d.get("note") or ""), uid()))
            party_post(table, i, -amt, "Payment " + ("received" if table == "customers" else "made"),
                       "PAY-%d" % cur.lastrowid, "%s %s" % (mode.upper(), d.get("note") or ""))
            audit("Payment " + ("received from " if table == "customers" else "made to ") + p["name"], "%.2f %s" % (amt, mode))
        return jsonify(one("SELECT * FROM %s WHERE id=?" % table, (i,)))

    def payments_list(i):
        return jsonify(rows("SELECT * FROM payments WHERE party_type=? AND party_id=? ORDER BY id DESC", (table, i)))

    def statement(i):
        p = one("SELECT * FROM %s WHERE id=?" % table, (i,))
        if not p:
            raise ApiError("Not found", 404)
        out, bal = [], 0.0
        for r in rows("SELECT * FROM ledger WHERE party_type=? AND party_id=? ORDER BY id", (table, i)):
            bal = r2(bal + r["debit"] - r["credit"])
            r["balance"] = bal
            out.append(r)
        return jsonify(party=p, entries=out[::-1])

    app.add_url_rule(base, table + "_list", lst, methods=["GET"])
    app.add_url_rule(base, table + "_create", create, methods=["POST"])
    app.add_url_rule(base + "/<int:i>", table + "_update", update, methods=["PUT"])
    app.add_url_rule(base + "/<int:i>", table + "_delete", delete, methods=["DELETE"])
    app.add_url_rule(base + "/<int:i>/payment", table + "_pay", pay, methods=["POST"])
    app.add_url_rule(base + "/<int:i>/payments", table + "_payments", payments_list, methods=["GET"])
    app.add_url_rule(base + "/<int:i>/statement", table + "_statement", statement, methods=["GET"])


party_routes("suppliers")
party_routes("customers")


# ---------------------------------------------------------------- purchases
@app.post("/api/purchases")
def purchase_create():
    d = body()
    items = d.get("items") or []
    if not items:
        raise ApiError("Add at least one item")
    paid = r2(num(d.get("paid")))
    paid_mode = str(d.get("paid_mode") or "cash")
    if paid_mode not in ("cash", "upi", "card", "bank"):
        raise ApiError("Invalid payment mode")
    with Tx():
        sup = one("SELECT * FROM suppliers WHERE id=? AND active=1", (d.get("supplier_id"),))
        if not sup:
            raise ApiError("Select a supplier")
        wid = get_wid(d.get("warehouse_id"))
        po = None
        if d.get("po_id"):
            po = one("SELECT * FROM purchase_orders WHERE id=?", (d["po_id"],))
            if not po or po["status"] != "open":
                raise ApiError("Purchase order is not open")
            if po["supplier_id"] != sup["id"]:
                raise ApiError("Purchase order belongs to a different supplier")
        lines, total = [], 0.0
        for it in items:
            p = one("SELECT * FROM products WHERE id=? AND active=1", (it.get("product_id"),))
            qty, cost = num(it.get("qty")), num(it.get("cost"))
            if not p:
                raise ApiError("Product not found")
            if qty <= 0 or cost < 0:
                raise ApiError("Invalid qty/cost for %s" % p["name"])
            price = num(it.get("price"), None)
            mrp = num(it.get("mrp"), None)
            if (price is not None and price < 0) or (mrp is not None and mrp < 0):
                raise ApiError("Invalid price for %s" % p["name"])
            lines.append((p, qty, cost, str(it.get("expiry") or "").strip(), price, mrp, str(it.get("batch_no") or "").strip()))
            total += qty * cost
        total = r2(total)
        if paid < 0 or paid > total + 0.005:
            raise ApiError("Paid amount must be between 0 and the bill total (%.2f)" % total)
        cur = db().execute("INSERT INTO purchases(bill_no,supplier_id,date,total,paid,note,paid_mode,po_id,user_id,created_at,warehouse_id) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                           (str(d.get("bill_no") or ""), sup["id"], str(d.get("date") or today()), total, paid,
                            str(d.get("note") or ""), paid_mode, po["id"] if po else None, uid(), now(), wid))
        pid = cur.lastrowid
        for p, qty, cost, exp, price, mrp, bno in lines:
            db().execute("INSERT INTO purchase_items(purchase_id,product_id,qty,cost,expiry,batch_no) VALUES(?,?,?,?,?,?)",
                         (pid, p["id"], qty, cost, exp, bno))
            db().execute("UPDATE products SET cost=?, price=COALESCE(?,price), mrp=COALESCE(?,mrp) WHERE id=?", (cost, price, mrp, p["id"]))
            add_stock(p["id"], wid, qty, "Purchase", "PUR-%d" % pid, bno, exp, cost)
        party_post("suppliers", sup["id"], total - paid, "Purchase", "PUR-%d" % pid, str(d.get("bill_no") or ""))
        if po:
            db().execute("UPDATE purchase_orders SET status='received', purchase_id=? WHERE id=?", (pid, po["id"]))
        audit("Purchase recorded", "PUR-%d %s %.2f" % (pid, sup["name"], total))
    return jsonify(id=pid, total=total), 201


@app.get("/api/purchases")
def purchase_list():
    return jsonify(rows("""SELECT pu.*, s.name AS supplier, w.name AS warehouse FROM purchases pu LEFT JOIN suppliers s ON s.id=pu.supplier_id
                           LEFT JOIN warehouses w ON w.id=pu.warehouse_id ORDER BY pu.id DESC LIMIT 500"""))


@app.get("/api/purchases/<int:i>")
def purchase_get(i):
    p = one("""SELECT pu.*, s.name AS supplier, w.name AS warehouse FROM purchases pu LEFT JOIN suppliers s ON s.id=pu.supplier_id
               LEFT JOIN warehouses w ON w.id=pu.warehouse_id WHERE pu.id=?""", (i,))
    if not p:
        raise ApiError("Not found", 404)
    p["items"] = rows("SELECT i.*, pr.name, pr.unit FROM purchase_items i LEFT JOIN products pr ON pr.id=i.product_id WHERE purchase_id=?", (i,))
    return jsonify(p)


# ---------------------------------------------------------------- purchase returns (debit notes)
@app.post("/api/purchase-returns")
def preturn_create():
    d = body()
    items = d.get("items") or []
    mode = str(d.get("refund_mode") or "adjust")
    if mode not in ("adjust", "cash", "upi", "bank"):
        raise ApiError("Invalid refund mode")
    with Tx():
        sup = one("SELECT * FROM suppliers WHERE id=? AND active=1", (d.get("supplier_id"),))
        if not sup:
            raise ApiError("Select a supplier")
        lines, total = [], 0.0
        for it in items:
            qty = num(it.get("qty"))
            if qty <= 0:
                continue
            p = one("SELECT * FROM products WHERE id=? AND active=1", (it.get("product_id"),))
            if not p:
                raise ApiError("Product not found")
            cost = num(it.get("cost"), p["cost"])
            if cost < 0:
                raise ApiError("Invalid cost")
            lines.append((p, qty, cost, str(it.get("batch_no") or "").strip()))
            total += qty * cost
        if not lines:
            raise ApiError("Add at least one item")
        total = r2(total)
        wid = get_wid(d.get("warehouse_id"))
        cur = db().execute("INSERT INTO purchase_returns(dn_no,supplier_id,purchase_id,date,amount,refund_mode,note,user_id) VALUES('',?,?,?,?,?,?,?)",
                           (sup["id"], d.get("purchase_id") or None, now(), total, mode, str(d.get("note") or ""), uid()))
        rid = cur.lastrowid
        dn = "DN-%05d" % rid
        db().execute("UPDATE purchase_returns SET dn_no=? WHERE id=?", (dn, rid))
        db().execute("UPDATE purchase_returns SET warehouse_id=? WHERE id=?", (wid, rid))
        for p, qty, cost, bno in lines:
            db().execute("INSERT INTO purchase_return_items(return_id,product_id,qty,cost) VALUES(?,?,?,?)", (rid, p["id"], qty, cost))
            take_stock(p["id"], wid, qty, "Returned to supplier", dn, find_batch(p["id"], wid, bno))
        if mode == "adjust":
            party_post("suppliers", sup["id"], -total, "Purchase return", dn, str(d.get("note") or ""))
        audit("Purchase return", "%s %s %.2f (%s)" % (dn, sup["name"], total, mode))
    return jsonify(id=rid, dn_no=dn, amount=total), 201


@app.get("/api/purchase-returns")
def preturn_list():
    return jsonify(rows("""SELECT r.*, s.name supplier FROM purchase_returns r LEFT JOIN suppliers s ON s.id=r.supplier_id
                           ORDER BY r.id DESC LIMIT 300"""))


# ---------------------------------------------------------------- purchase orders
@app.get("/api/po")
def po_list():
    return jsonify(rows("""SELECT o.*, s.name supplier, (SELECT COUNT(*) FROM po_items WHERE po_id=o.id) lines
                           FROM purchase_orders o LEFT JOIN suppliers s ON s.id=o.supplier_id ORDER BY o.id DESC LIMIT 300"""))


def load_po(i):
    o = one("""SELECT o.*, s.name supplier, s.phone supplier_phone, s.address supplier_address, s.gstin supplier_gstin
               FROM purchase_orders o LEFT JOIN suppliers s ON s.id=o.supplier_id WHERE o.id=?""", (i,))
    if not o:
        raise ApiError("Purchase order not found", 404)
    o["items"] = rows("SELECT i.*, p.name, p.unit, p.sku FROM po_items i LEFT JOIN products p ON p.id=i.product_id WHERE po_id=?", (i,))
    return o


@app.get("/api/po/<int:i>")
def po_get(i):
    return jsonify(load_po(i))


@app.post("/api/po")
def po_create():
    d = body()
    with Tx():
        sup = one("SELECT * FROM suppliers WHERE id=? AND active=1", (d.get("supplier_id"),))
        if not sup:
            raise ApiError("Select a supplier")
        lines, total = [], 0.0
        for it in d.get("items") or []:
            qty, cost = num(it.get("qty")), num(it.get("cost"))
            if qty <= 0:
                continue
            p = one("SELECT id,name FROM products WHERE id=? AND active=1", (it.get("product_id"),))
            if not p or cost < 0:
                raise ApiError("Invalid line")
            lines.append((p["id"], qty, cost))
            total += qty * cost
        if not lines:
            raise ApiError("Add at least one item")
        cur = db().execute("INSERT INTO purchase_orders(supplier_id,date,expected,note,total,user_id) VALUES(?,?,?,?,?,?)",
                           (sup["id"], today(), str(d.get("expected") or ""), str(d.get("note") or ""), r2(total), uid()))
        for pid, qty, cost in lines:
            db().execute("INSERT INTO po_items(po_id,product_id,qty,cost) VALUES(?,?,?,?)", (cur.lastrowid, pid, qty, cost))
        audit("Purchase order created", "PO-%d %s" % (cur.lastrowid, sup["name"]))
    return jsonify(id=cur.lastrowid), 201


@app.post("/api/po/<int:i>/cancel")
def po_cancel(i):
    o = one("SELECT * FROM purchase_orders WHERE id=?", (i,))
    if not o or o["status"] != "open":
        raise ApiError("Only open orders can be cancelled")
    db().execute("UPDATE purchase_orders SET status='cancelled' WHERE id=?", (i,))
    audit("Purchase order cancelled", "PO-%d" % i)
    return jsonify(ok=True)


@app.get("/api/po/suggest")
def po_suggest():
    """Low-stock items with a suggested order quantity (top up to twice the reorder level)."""
    out = []
    for p in rows("SELECT id,name,unit,stock,reorder,cost FROM products WHERE active=1 AND stock<=reorder ORDER BY name"):
        p["suggested"] = max(round(p["reorder"] * 2 - p["stock"], 3), 1)
        out.append(p)
    return jsonify(out)


# ---------------------------------------------------------------- sales / POS
def round_half_up(x):
    return math.floor(x + 0.5 + 1e-9)


@app.post("/api/sales")
def sale_create():
    d = body()
    items = d.get("items") or []
    if not items:
        raise ApiError("Cart is empty")
    mode = str(d.get("payment_mode") or "cash").lower()
    if mode not in ("cash", "upi", "card", "credit", "split"):
        raise ApiError("Invalid payment mode")
    discount = r2(num(d.get("discount")))
    redeem = num(d.get("redeem_points"))
    cust_id = d.get("customer_id") or None
    s = cfg()
    loyalty = s["loyalty_enabled"] == "1"
    earn_per, point_value = num(s["loyalty_earn_per"]), num(s["loyalty_point_value"])
    with Tx():
        wid = get_wid(d.get("warehouse_id"))
        cust = None
        if cust_id:
            cust = one("SELECT * FROM customers WHERE id=? AND active=1", (cust_id,))
            if not cust:
                raise ApiError("Customer not found")
        merged, customs = {}, []
        for it in items:
            if it.get("custom"):  # loose / misc item that is not in the product list: no stock is tracked
                c = it["custom"] if isinstance(it["custom"], dict) else {}
                cname, cprice, cgst, cqty = str(c.get("name") or "").strip()[:80], num(c.get("price")), num(c.get("gst")), num(it.get("qty"))
                if not cname:
                    raise ApiError("Custom item needs a name")
                if cprice < 0 or cqty <= 0 or not 0 <= cgst <= 100:
                    raise ApiError("Invalid price, quantity or GST for %s" % cname)
                customs.append(({"id": None, "name": cname, "price": cprice, "gst": cgst, "cost": max(0.0, num(c.get("cost"))),
                                 "mrp": cprice, "hsn": str(c.get("hsn") or ""), "unit": str(c.get("unit") or "pcs")}, cqty))
                continue
            try:
                k = int(it["product_id"])
            except (KeyError, TypeError, ValueError):
                raise ApiError("Invalid cart item")
            merged[k] = merged.get(k, 0) + num(it.get("qty"))
        lines, subtotal = [], 0.0
        for pid, qty in merged.items():
            p = one("SELECT * FROM products WHERE id=? AND active=1", (pid,))
            if not p:
                raise ApiError("A product in the cart no longer exists")
            if qty <= 0:
                raise ApiError("Quantity must be positive for %s" % p["name"])
            have = wstock(pid, wid)
            if qty > have + 1e-9:
                raise ApiError("Not enough stock for %s in %s (available %g %s)" % (p["name"], wh_name(wid), round(have, 3), p["unit"]))
            lt = r2(qty * p["price"])
            subtotal += lt
            lines.append((p, qty, lt))
        for p, qty in customs:
            lt = r2(qty * p["price"])
            subtotal += lt
            lines.append((p, qty, lt))
        if not lines:
            raise ApiError("Cart is empty")
        subtotal = r2(subtotal)
        if discount < 0 or discount > subtotal + 0.005:
            raise ApiError("Discount must be between 0 and %.2f" % subtotal)
        points_value = 0.0
        if redeem:
            if redeem < 0 or redeem != int(redeem):
                raise ApiError("Points to redeem must be a whole number")
            if not loyalty:
                raise ApiError("Loyalty points are switched off")
            if not cust:
                raise ApiError("Select the customer to redeem points")
            if redeem > cust["points"] + 1e-9:
                raise ApiError("Customer has only %g points" % cust["points"])
            points_value = r2(redeem * point_value)
            if points_value > subtotal - discount + 0.005:
                raise ApiError("Points value is more than the bill")
        net = r2(subtotal - discount - points_value)
        ratio = net / subtotal if subtotal else 1
        total = float(round_half_up(net)) if s["round_off"] == "1" else net
        round_off = r2(total - net)
        # payments
        pays = []
        if mode in ("cash", "upi", "card"):
            pays = [(mode, total)]
        elif mode == "credit":
            paid_now = r2(num(d.get("paid")))
            if paid_now < 0 or paid_now > total + 0.005:
                raise ApiError("Paid amount must be between 0 and %.2f" % total)
            pm = str(d.get("paid_mode") or "cash")
            if pm not in ("cash", "upi", "card"):
                raise ApiError("Invalid payment mode")
            if paid_now > 0:
                pays = [(pm, paid_now)]
        else:
            sp = d.get("split") or {}
            for m in ("cash", "upi", "card"):
                a = r2(num(sp.get(m)))
                if a < 0:
                    raise ApiError("Split amounts cannot be negative")
                if a > 0:
                    pays.append((m, a))
            if sum(a for _, a in pays) > total + 0.005:
                raise ApiError("Split payments (%.2f) are more than the bill total (%.2f)" % (sum(a for _, a in pays), total))
        paid = r2(sum(a for _, a in pays))
        due = r2(total - paid)
        if due > 0.005:
            if not cust:
                raise ApiError("Select a customer for credit (udhaar) - %.2f is unpaid" % due)
            if cust["credit_limit"] > 0 and cust["balance"] + due > cust["credit_limit"] + 0.005:
                raise ApiError("Credit limit exceeded: %s owes %.2f, limit %.2f" % (cust["name"], cust["balance"], cust["credit_limit"]))
        earned = math.floor(total / earn_per + 1e-9) if (loyalty and cust and earn_per > 0) else 0
        t_taxable = t_gst = 0.0
        prepared = []
        for p, qty, lt in lines:  # prices are GST-inclusive
            line_net = lt * ratio
            taxable = line_net / (1 + p["gst"] / 100)
            prepared.append((p, qty, lt, r2(taxable), r2(line_net - taxable)))
            t_taxable += taxable
            t_gst += line_net - taxable
        cur = db().execute("""INSERT INTO sales(invoice_no,date,customer_id,subtotal,discount,taxable,gst,total,paid,payment_mode,
                              user_id,round_off,points_earned,points_redeemed,points_value) VALUES('',?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                           (now(), cust["id"] if cust else None, subtotal, discount, r2(t_taxable), r2(t_gst), total, paid,
                            mode, uid(), round_off, earned, redeem, points_value))
        sid = cur.lastrowid
        db().execute("UPDATE sales SET warehouse_id=? WHERE id=?", (wid, sid))
        inv = "INV-%06d" % sid
        db().execute("UPDATE sales SET invoice_no=? WHERE id=?", (inv, sid))
        for m, a in pays:
            db().execute("INSERT INTO sale_payments(sale_id,mode,amount) VALUES(?,?,?)", (sid, m, a))
        for p, qty, lt, taxable, gst_amt in prepared:
            alloc = take_stock(p["id"], wid, qty, "Sale", inv) if p["id"] else []  # first-expiry-first-out
            unit_cost = sum(q * c for _, q, c in alloc) / qty if alloc else p["cost"]
            si = db().execute("""INSERT INTO sale_items(sale_id,product_id,name,qty,price,gst,line_total,taxable,gst_amt,cost,mrp,hsn)
                                 VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
                              (sid, p["id"], p["name"], qty, p["price"], p["gst"], lt, taxable, gst_amt, round(unit_cost, 4), p["mrp"], p["hsn"])).lastrowid
            for bid, q, _ in alloc:
                db().execute("INSERT INTO sale_item_batches(sale_item_id,batch_id,qty) VALUES(?,?,?)", (si, bid, q))
        if cust and due > 0.005:
            party_post("customers", cust["id"], due, "Sale on credit", inv)
        if cust and (earned or redeem):
            db().execute("UPDATE customers SET points=MAX(0, points-?+?) WHERE id=?", (redeem, earned, cust["id"]))
        if d.get("hold_id"):
            db().execute("DELETE FROM holds WHERE id=?", (d["hold_id"],))
    return jsonify(id=sid, invoice_no=inv, total=total, paid=paid, due=due, points_earned=earned,
                   customer_phone=cust["phone"] if cust else ""), 201


@app.get("/api/sales")
def sale_list():
    sql = """SELECT s.*, c.name AS customer, u.username AS cashier,
             (SELECT COALESCE(SUM(amount),0) FROM sale_returns WHERE sale_id=s.id) AS returned
             FROM sales s LEFT JOIN customers c ON c.id=s.customer_id LEFT JOIN users u ON u.id=s.user_id WHERE 1=1"""
    args = []
    if request.args.get("from"):
        sql += " AND date(s.date)>=?"
        args.append(request.args["from"])
    if request.args.get("to"):
        sql += " AND date(s.date)<=?"
        args.append(request.args["to"])
    if request.args.get("customer_id"):
        sql += " AND s.customer_id=?"
        args.append(request.args["customer_id"])
    if request.args.get("q"):
        sql += " AND (s.invoice_no LIKE ? OR c.name LIKE ? OR c.phone LIKE ?)"
        args += ["%" + request.args["q"] + "%"] * 3
    return jsonify(rows(sql + " ORDER BY s.id DESC LIMIT 500", args))


def load_sale(i):
    s = one("""SELECT s.*, c.name AS customer, c.phone AS customer_phone, c.points AS customer_points, c.gstin AS customer_gstin,
               c.balance AS customer_balance, u.name AS cashier_name, u.username AS cashier
               FROM sales s LEFT JOIN customers c ON c.id=s.customer_id LEFT JOIN users u ON u.id=s.user_id WHERE s.id=?""", (i,))
    if not s:
        raise ApiError("Sale not found", 404)
    s["items"] = rows("""SELECT si.*, (SELECT COALESCE(SUM(qty),0) FROM sale_return_items WHERE sale_item_id=si.id) AS returned
                         FROM sale_items si WHERE sale_id=?""", (i,))
    s["payments"] = rows("SELECT mode, amount FROM sale_payments WHERE sale_id=?", (i,))
    s["returns"] = rows("SELECT id, cn_no, date, amount, refund_mode FROM sale_returns WHERE sale_id=?", (i,))
    return s


@app.get("/api/sales/<int:i>")
def sale_get(i):
    return jsonify(load_sale(i))


def restock_item(si, qty, reason, ref, wid=None):
    """Put sold quantity back into the batches it was taken from (older sales without batch records go to the default godown)."""
    if not si["product_id"]:  # custom item - no stock
        return
    left = qty
    for a in rows("SELECT * FROM sale_item_batches WHERE sale_item_id=? ORDER BY id", (si["id"],)):
        t = min(a["qty"] - a["returned"], left)
        if t <= 1e-9:
            continue
        add_stock(si["product_id"], None, t, reason, ref, batch_id=a["batch_id"])
        db().execute("UPDATE sale_item_batches SET returned=returned+? WHERE id=?", (t, a["id"]))
        left -= t
        if left <= 1e-9:
            return
    if left > 1e-9:
        add_stock(si["product_id"], wid or default_wid(), left, reason, ref, "RETURN", "", si["cost"])


@app.post("/api/sales/<int:i>/cancel")
def sale_cancel(i):
    with Tx():
        s = one("SELECT * FROM sales WHERE id=?", (i,))
        if not s:
            raise ApiError("Sale not found", 404)
        if s["status"] == "cancelled":
            raise ApiError("Already cancelled")
        if one("SELECT 1 FROM sale_returns WHERE sale_id=?", (i,)):
            raise ApiError("This invoice has returns - return the remaining items instead of cancelling")
        for it in rows("SELECT * FROM sale_items WHERE sale_id=?", (i,)):
            restock_item(it, it["qty"], "Sale cancelled", s["invoice_no"], s.get("warehouse_id"))
        due = r2(s["total"] - s["paid"])
        if s["customer_id"] and due > 0:
            party_post("customers", s["customer_id"], -due, "Sale cancelled", s["invoice_no"])
        if s["customer_id"] and (s["points_earned"] or s["points_redeemed"]):
            db().execute("UPDATE customers SET points=MAX(0, points-?+?) WHERE id=?", (s["points_earned"], s["points_redeemed"], s["customer_id"]))
        db().execute("UPDATE sales SET status='cancelled', cancelled_at=? WHERE id=?", (now(), i))
        audit("Invoice cancelled", "%s %.2f" % (s["invoice_no"], s["total"]))
    return jsonify(ok=True)


@app.post("/api/sales/<int:i>/return")
def sale_return(i):
    """Partial / full return against an invoice. Refund is the line's share of the bill after discount."""
    d = body()
    mode = str(d.get("refund_mode") or "cash")
    if mode not in ("cash", "upi", "adjust"):
        raise ApiError("Invalid refund mode")
    restock = 0 if str(d.get("restock", "1")) in ("0", "false", "False") else 1
    s_cfg = cfg()
    with Tx():
        s = one("SELECT * FROM sales WHERE id=?", (i,))
        if not s:
            raise ApiError("Sale not found", 404)
        if s["status"] != "completed":
            raise ApiError("Invoice is cancelled")
        if mode == "adjust" and not s["customer_id"]:
            raise ApiError("Adjusting in account needs a customer on the invoice")
        lines, amount = [], 0.0
        for it in d.get("items") or []:
            qty = num(it.get("qty"))
            if qty <= 0:
                continue
            si = one("SELECT * FROM sale_items WHERE id=? AND sale_id=?", (it.get("sale_item_id"), i))
            if not si:
                raise ApiError("Item is not on this invoice")
            done = val("SELECT SUM(qty) FROM sale_return_items WHERE sale_item_id=?", (si["id"],))
            if qty > si["qty"] - done + 1e-9:
                raise ApiError("Only %g of %s can still be returned" % (si["qty"] - done, si["name"]))
            frac = qty / si["qty"]
            amt = r2((si["taxable"] + si["gst_amt"]) * frac)
            taxable = r2(si["taxable"] * frac)
            lines.append((si, qty, amt, taxable, r2(amt - taxable)))
            amount += amt
        if not lines:
            raise ApiError("Enter the quantity to return")
        amount = r2(amount)
        cur = db().execute("INSERT INTO sale_returns(cn_no,sale_id,date,amount,refund_mode,reason,restock,user_id) VALUES('',?,?,?,?,?,?,?)",
                           (i, now(), amount, mode, str(d.get("reason") or ""), restock, uid()))
        rid = cur.lastrowid
        cn = "CN-%06d" % rid
        db().execute("UPDATE sale_returns SET cn_no=? WHERE id=?", (cn, rid))
        for si, qty, amt, taxable, gst_amt in lines:
            db().execute("""INSERT INTO sale_return_items(return_id,sale_item_id,product_id,name,qty,amount,taxable,gst_amt,gst,cost,hsn)
                            VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
                         (rid, si["id"], si["product_id"], si["name"], qty, amt, taxable, gst_amt, si["gst"], si["cost"], si["hsn"]))
            if restock:
                restock_item(si, qty, "Sale return", cn, s.get("warehouse_id"))
        if mode == "adjust":
            party_post("customers", s["customer_id"], -amount, "Sale return", cn, s["invoice_no"])
        earn_per = num(s_cfg["loyalty_earn_per"])
        if s["customer_id"] and s["points_earned"] and earn_per > 0:
            lose = min(s["points_earned"], math.floor(amount / earn_per + 1e-9))
            if lose:
                db().execute("UPDATE customers SET points=MAX(0, points-?) WHERE id=?", (lose, s["customer_id"]))
        audit("Sale return", "%s on %s %.2f (%s%s)" % (cn, s["invoice_no"], amount, mode, "" if restock else ", not restocked"))
    return jsonify(id=rid, cn_no=cn, amount=amount), 201


@app.get("/api/returns")
def returns_list():
    return jsonify(rows("""SELECT r.*, s.invoice_no, c.name customer FROM sale_returns r LEFT JOIN sales s ON s.id=r.sale_id
                           LEFT JOIN customers c ON c.id=s.customer_id ORDER BY r.id DESC LIMIT 300"""))


# ---------------------------------------------------------------- held bills
@app.get("/api/holds")
def holds_list():
    out = rows("SELECT h.*, u.username FROM holds h LEFT JOIN users u ON u.id=h.user_id ORDER BY h.id DESC")
    for h in out:
        h["data"] = json.loads(h["data"] or "{}")
    return jsonify(out)


@app.post("/api/holds")
def holds_create():
    d = body()
    if not (d.get("data") or {}).get("cart"):
        raise ApiError("Cart is empty")
    cur = db().execute("INSERT INTO holds(label,data,user_id,created_at) VALUES(?,?,?,?)",
                       (str(d.get("label") or "Bill")[:60], json.dumps(d["data"]), uid(), now()))
    return jsonify(id=cur.lastrowid), 201


@app.delete("/api/holds/<int:i>")
def holds_delete(i):
    db().execute("DELETE FROM holds WHERE id=?", (i,))
    return jsonify(ok=True)


# ---------------------------------------------------------------- expenses
@app.get("/api/expenses")
def expenses_list():
    sql = "SELECT e.*, u.username FROM expenses e LEFT JOIN users u ON u.id=e.user_id WHERE 1=1"
    args = []
    if request.args.get("from"):
        sql += " AND e.date>=?"
        args.append(request.args["from"])
    if request.args.get("to"):
        sql += " AND e.date<=?"
        args.append(request.args["to"])
    cats = sorted(set(EXPENSE_CATEGORIES) | {r["category"] for r in rows("SELECT DISTINCT category FROM expenses")})
    return jsonify(items=rows(sql + " ORDER BY e.date DESC, e.id DESC LIMIT 1000", args), categories=cats)


@app.post("/api/expenses")
def expenses_create():
    d = body()
    amt = r2(num(d.get("amount")))
    cat = str(d.get("category") or "").strip()
    mode = str(d.get("mode") or "cash")
    if amt <= 0:
        raise ApiError("Amount must be positive")
    if not cat:
        raise ApiError("Category is required")
    if mode not in ("cash", "upi", "card", "bank"):
        raise ApiError("Invalid payment mode")
    cur = db().execute("INSERT INTO expenses(date,category,amount,mode,note,user_id,created_at) VALUES(?,?,?,?,?,?,?)",
                       (str(d.get("date") or today()), cat, amt, mode, str(d.get("note") or ""), uid(), now()))
    audit("Expense added", "%s %.2f" % (cat, amt))
    return jsonify(id=cur.lastrowid), 201


@app.delete("/api/expenses/<int:i>")
def expenses_delete(i):
    e = one("SELECT * FROM expenses WHERE id=?", (i,))
    db().execute("DELETE FROM expenses WHERE id=?", (i,))
    if e:
        audit("Expense deleted", "%s %.2f %s" % (e["category"], e["amount"], e["date"]))
    return jsonify(ok=True)


# ---------------------------------------------------------------- cash register / day close
def register_summary(r):
    a, b = r["opened_at"], r["closed_at"] or "9999"
    win = (a, b)
    by_mode = {x["mode"]: x["v"] for x in rows("""SELECT sp.mode, ROUND(SUM(sp.amount),2) v FROM sale_payments sp JOIN sales s ON s.id=sp.sale_id
                                                    WHERE s.status='completed' AND s.date>=? AND s.date<=? GROUP BY sp.mode""", win)}
    sm = {
        "sales_count": val("SELECT COUNT(*) FROM sales WHERE status='completed' AND date>=? AND date<=?", win),
        "sales_total": val("SELECT ROUND(SUM(total),2) FROM sales WHERE status='completed' AND date>=? AND date<=?", win),
        "cash_sales": by_mode.get("cash", 0), "upi_sales": by_mode.get("upi", 0), "card_sales": by_mode.get("card", 0),
        "credit_sales": val("SELECT ROUND(SUM(total-paid),2) FROM sales WHERE status='completed' AND date>=? AND date<=?", win),
        "cash_refunds": val("SELECT ROUND(SUM(amount),2) FROM sale_returns WHERE refund_mode='cash' AND date>=? AND date<=?", win),
        "customer_receipts": val("SELECT ROUND(SUM(amount),2) FROM payments WHERE party_type='customers' AND mode='cash' AND date>=? AND date<=?", win),
        "supplier_payments": val("SELECT ROUND(SUM(amount),2) FROM payments WHERE party_type='suppliers' AND mode='cash' AND date>=? AND date<=?", win)
        + val("SELECT ROUND(SUM(paid),2) FROM purchases WHERE paid_mode='cash' AND created_at>=? AND created_at<=?", win),
        "supplier_refunds": val("SELECT ROUND(SUM(amount),2) FROM purchase_returns WHERE refund_mode='cash' AND date>=? AND date<=?", win),
        "cash_expenses": val("SELECT ROUND(SUM(amount),2) FROM expenses WHERE mode='cash' AND created_at>=? AND created_at<=?", win),
    }
    sm["expected"] = r2(r["opening"] + sm["cash_sales"] - sm["cash_refunds"] + sm["customer_receipts"]
                        - sm["supplier_payments"] + sm["supplier_refunds"] - sm["cash_expenses"])
    return sm


@app.get("/api/register")
def register_current():
    r = one("SELECT r.*, u.username FROM registers r LEFT JOIN users u ON u.id=r.user_id WHERE status='open' ORDER BY id DESC LIMIT 1")
    if r:
        r["summary"] = register_summary(r)
    last = one("SELECT counted FROM registers WHERE status='closed' ORDER BY id DESC LIMIT 1")
    return jsonify(open=r, last_counted=last["counted"] if last else 0)


@app.post("/api/register/open")
def register_open():
    opening = r2(num(body().get("opening")))
    if opening < 0:
        raise ApiError("Opening cash cannot be negative")
    with Tx():
        if one("SELECT 1 FROM registers WHERE status='open'"):
            raise ApiError("Register is already open")
        db().execute("INSERT INTO registers(user_id,opened_at,opening,status) VALUES(?,?,?, 'open')", (uid(), now(), opening))
        audit("Register opened", "%.2f" % opening)
    return register_current()


@app.post("/api/register/close")
def register_close():
    d = body()
    counted = r2(num(d.get("counted")))
    if counted < 0:
        raise ApiError("Counted cash cannot be negative")
    with Tx():
        r = one("SELECT * FROM registers WHERE status='open' ORDER BY id DESC LIMIT 1")
        if not r:
            raise ApiError("No open register")
        r["closed_at"] = now()
        sm = register_summary(r)
        db().execute("UPDATE registers SET closed_at=?, counted=?, expected=?, note=?, status='closed', closed_by=? WHERE id=?",
                     (r["closed_at"], counted, sm["expected"], str(d.get("note") or ""), uid(), r["id"]))
        audit("Register closed", "expected %.2f counted %.2f diff %.2f" % (sm["expected"], counted, counted - sm["expected"]))
    return jsonify(id=r["id"], expected=sm["expected"], counted=counted, difference=r2(counted - sm["expected"]), summary=sm)


@app.get("/api/register/history")
def register_history():
    return jsonify(rows("""SELECT r.*, u.username opened_by, u2.username closed_by_name FROM registers r LEFT JOIN users u ON u.id=r.user_id
                           LEFT JOIN users u2 ON u2.id=r.closed_by ORDER BY r.id DESC LIMIT 100"""))


# ---------------------------------------------------------------- printable documents
ONES = ("Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen "
        "Seventeen Eighteen Nineteen").split()
TENS = "_ _ Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety".split()


def _two(n):
    return ONES[n] if n < 20 else TENS[n // 10] + ("" if n % 10 == 0 else " " + ONES[n % 10])


def _words(n):
    if n == 0:
        return "Zero"
    parts = []
    crore, n = divmod(n, 10 ** 7)
    lakh, n = divmod(n, 10 ** 5)
    th, n = divmod(n, 1000)
    h, n = divmod(n, 100)
    if crore:
        parts.append(_words(crore) + " Crore")
    if lakh:
        parts.append(_two(lakh) + " Lakh")
    if th:
        parts.append(_two(th) + " Thousand")
    if h:
        parts.append(ONES[h] + " Hundred")
    if n:
        parts.append(_two(n))
    return " ".join(parts)


def amount_words(x):
    x = abs(float(x))
    rupees = int(x + 1e-9)
    paise = int(round((x - rupees) * 100))
    if paise == 100:
        rupees, paise = rupees + 1, 0
    return "Rupees " + _words(rupees) + (" and " + _two(paise) + " Paise" if paise else "") + " Only"


def barcode_svg(data, height=34):
    """Code 128 barcode as inline SVG (needs python-barcode; falls back to plain text)."""
    try:
        import barcode as pybarcode
        mods = pybarcode.get("code128", str(data)).build()[0]
    except Exception:
        return Markup('<div style="font:12px monospace">%s</div>' % Markup.escape(data))
    rects, x = [], 0
    for m in re.finditer(r"1+|0+", mods):
        w = len(m.group())
        if m.group()[0] == "1":
            rects.append('<rect x="%d" y="0" width="%d" height="%d"/>' % (x + 6, w, height))
        x += w
    return Markup('<svg viewBox="0 0 %d %d" preserveAspectRatio="none" style="width:100%%;height:%dpx">%s</svg>'
                  % (x + 12, height, height, "".join(rects)))


PRINT_CSS = """body{font-family:Arial,sans-serif;font-size:13px;max-width:380px;margin:12px auto;color:#111}
h2,h3,p{margin:2px 0;text-align:center} table{width:100%;border-collapse:collapse;margin-top:8px}
th,td{padding:3px 2px;border-bottom:1px dashed #999;text-align:right} th:first-child,td:first-child{text-align:left}
.tot td{border:none} .b{font-weight:bold} .c{text-align:center} .x{color:#c00;font-weight:bold;text-align:center;font-size:18px}
.sm{font-size:11px;color:#444} .save{border:1px dashed #111;padding:4px;margin-top:6px;text-align:center;font-weight:bold}
@media print{.np{display:none} body{margin:0}}"""

INVOICE_HTML = """<!doctype html><html><head><meta charset="utf-8"><title>{{ s.invoice_no }}</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><style>{{ css }}</style></head><body>
<h2>{{ cfg.shop_name }}</h2><p>{{ cfg.shop_address }}</p>
{% if cfg.shop_phone %}<p>Ph: {{ cfg.shop_phone }}</p>{% endif %}{% if cfg.shop_gstin %}<p>GSTIN: {{ cfg.shop_gstin }}</p>{% endif %}
<h3>TAX INVOICE</h3>{% if s.status=='cancelled' %}<div class="x">CANCELLED</div>{% endif %}
<p class="c">{{ s.invoice_no }} &middot; {{ s.date }}</p>
{% if s.cashier %}<p class="c sm">Cashier: {{ s.cashier_name or s.cashier }}</p>{% endif %}
{% if s.customer %}<p class="c">Customer: {{ s.customer }} {{ s.customer_phone or '' }}</p>{% if s.customer_gstin %}<p class="c sm">GSTIN: {{ s.customer_gstin }}</p>{% endif %}{% endif %}
<table><tr><th>Item</th><th>Qty</th><th>Rate</th><th>GST%</th><th>Amount</th></tr>
{% for i in s['items'] %}<tr><td>{{ i.name }}{% if i.mrp > i.price %}<br><span class="sm">MRP {{ '%.2f'|format(i.mrp) }}</span>{% endif %}</td>
<td>{{ '%g'|format(i.qty) }}</td><td>{{ '%.2f'|format(i.price) }}</td><td>{{ '%g'|format(i.gst) }}</td><td>{{ '%.2f'|format(i.line_total) }}</td></tr>{% endfor %}
</table><table class="tot">
<tr><td>Subtotal ({{ s['items']|length }} items)</td><td>{{ '%.2f'|format(s.subtotal) }}</td></tr>
{% if s.discount %}<tr><td>Discount</td><td>-{{ '%.2f'|format(s.discount) }}</td></tr>{% endif %}
{% if s.points_value %}<tr><td>Points redeemed ({{ '%g'|format(s.points_redeemed) }})</td><td>-{{ '%.2f'|format(s.points_value) }}</td></tr>{% endif %}
<tr><td>Taxable value</td><td>{{ '%.2f'|format(s.taxable) }}</td></tr>
<tr><td>CGST</td><td>{{ '%.2f'|format(s.gst/2) }}</td></tr><tr><td>SGST</td><td>{{ '%.2f'|format(s.gst/2) }}</td></tr>
{% if s.round_off %}<tr><td>Round off</td><td>{{ '%+.2f'|format(s.round_off) }}</td></tr>{% endif %}
<tr class="b"><td>TOTAL</td><td>{{ '%.2f'|format(s.total) }}</td></tr>
{% for p in s.payments %}<tr><td>Paid ({{ p.mode|upper }})</td><td>{{ '%.2f'|format(p.amount) }}</td></tr>{% endfor %}
{% if s.total-s.paid>0.005 %}<tr class="b"><td>Balance due (credit)</td><td>{{ '%.2f'|format(s.total-s.paid) }}</td></tr>{% endif %}
{% for r in s.returns %}<tr><td>Returned {{ r.cn_no }}</td><td>-{{ '%.2f'|format(r.amount) }}</td></tr>{% endfor %}
</table><p class="sm" style="margin-top:6px">{{ words }}</p>
{% if saved > 0.005 %}<div class="save">You saved &#8377;{{ '%.2f'|format(saved) }} on this bill!</div>{% endif %}
{% if s.customer and (s.points_earned or s.points_redeemed) %}<p class="sm">Points earned: {{ '%g'|format(s.points_earned) }} &middot; Balance: {{ '%g'|format(s.customer_points) }}</p>{% endif %}
<p style="margin-top:10px">{{ cfg.invoice_footer }}</p>
<p class="np"><br><button onclick="(window.AndroidApp?AndroidApp.print():window.print())">Print</button></p>
<script>if(location.search.indexOf('print=1')>-1)(window.AndroidApp?AndroidApp.print():window.print())</script></body></html>"""

DOC_HTML = """<!doctype html><html><head><meta charset="utf-8"><title>{{ title }} {{ no }}</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><style>{{ css }}{% if wide %} body{max-width:760px}{% endif %}</style></head><body>
<h2>{{ cfg.shop_name }}</h2><p>{{ cfg.shop_address }}</p>
{% if cfg.shop_phone %}<p>Ph: {{ cfg.shop_phone }}</p>{% endif %}{% if cfg.shop_gstin %}<p>GSTIN: {{ cfg.shop_gstin }}</p>{% endif %}
<h3>{{ title }}</h3><p class="c">{{ no }} &middot; {{ date }}</p>
{% for l in info %}<p class="c">{{ l }}</p>{% endfor %}
<table><tr>{% for c in cols %}<th>{{ c }}</th>{% endfor %}</tr>
{% for r in lines %}<tr>{% for v in r %}<td>{{ v }}</td>{% endfor %}</tr>{% endfor %}</table>
<table class="tot">{% for k, v in totals %}<tr class="{{ 'b' if loop.last else '' }}"><td>{{ k }}</td><td>{{ v }}</td></tr>{% endfor %}</table>
{% if words %}<p class="sm" style="margin-top:6px">{{ words }}</p>{% endif %}
{% if note %}<p class="sm" style="margin-top:6px">Note: {{ note }}</p>{% endif %}
<p class="np"><br><button onclick="(window.AndroidApp?AndroidApp.print():window.print())">Print</button></p>
<script>if(location.search.indexOf('print=1')>-1)(window.AndroidApp?AndroidApp.print():window.print())</script></body></html>"""

LABELS_HTML = """<!doctype html><html><head><meta charset="utf-8"><title>Barcode labels</title><style>
body{font-family:Arial,sans-serif;margin:10px} .g{display:flex;flex-wrap:wrap;gap:4px}
.l{width:50mm;height:30mm;border:1px dashed #bbb;padding:2mm 3mm;box-sizing:border-box;overflow:hidden;page-break-inside:avoid}
.n{font-size:10px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.s{font-size:8px;color:#333}
.p{display:flex;justify-content:space-between;font-size:10px}.code{font:9px monospace;text-align:center}
@media print{.np{display:none}.l{border-color:transparent}}</style></head><body>
<p class="np"><button onclick="(window.AndroidApp?AndroidApp.print():window.print())">Print labels</button> &nbsp; 50 &times; 30 mm labels</p><div class="g">
{% for p in labels %}<div class="l"><div class="s">{{ shop }}</div><div class="n">{{ p.name }}</div>{{ p.svg }}<div class="code">{{ p.code }}</div>
<div class="p"><span>MRP &#8377;{{ '%.2f'|format(p.mrp) }}</span><b>Our price &#8377;{{ '%.2f'|format(p.price) }}</b></div></div>{% endfor %}
</div></body></html>"""


@app.get("/invoice/<int:i>")
@app.get("/print/invoice/<int:i>")
def invoice(i):
    try:
        s = load_sale(i)
    except ApiError:
        abort(404)
    saved = sum(max(0, (it["mrp"] or 0) - it["price"]) * it["qty"] for it in s["items"]) + s["discount"] + s["points_value"]
    return render_template_string(INVOICE_HTML, s=s, cfg=cfg(), css=PRINT_CSS, saved=saved, words=amount_words(s["total"]))


@app.get("/print/credit-note/<int:i>")
def credit_note(i):
    r = one("""SELECT r.*, s.invoice_no, c.name customer, c.phone FROM sale_returns r LEFT JOIN sales s ON s.id=r.sale_id
               LEFT JOIN customers c ON c.id=s.customer_id WHERE r.id=?""", (i,))
    if not r:
        abort(404)
    items = rows("SELECT * FROM sale_return_items WHERE return_id=?", (i,))
    info = ["Against invoice " + r["invoice_no"]] + (["Customer: %s %s" % (r["customer"], r["phone"] or "")] if r["customer"] else [])
    refund = {"cash": "Cash refund", "upi": "UPI refund", "adjust": "Adjusted in customer account"}[r["refund_mode"]]
    lines = [[it["name"], "%g" % it["qty"], "%g%%" % it["gst"], "%.2f" % it["amount"]] for it in items]
    totals = [("Taxable value", "%.2f" % sum(x["taxable"] for x in items)), ("GST", "%.2f" % sum(x["gst_amt"] for x in items)),
              ("Total (%s)" % refund, "%.2f" % r["amount"])]
    return render_template_string(DOC_HTML, title="CREDIT NOTE", no=r["cn_no"], date=r["date"], info=info, cols=["Item", "Qty", "GST", "Amount"],
                                  lines=lines, totals=totals, note=r["reason"], words=amount_words(r["amount"]), cfg=cfg(), css=PRINT_CSS)


@app.get("/print/debit-note/<int:i>")
def debit_note(i):
    r = one("SELECT r.*, s.name supplier, s.gstin FROM purchase_returns r LEFT JOIN suppliers s ON s.id=r.supplier_id WHERE r.id=?", (i,))
    if not r:
        abort(404)
    items = rows("SELECT i.*, p.name FROM purchase_return_items i LEFT JOIN products p ON p.id=i.product_id WHERE return_id=?", (i,))
    lines = [[it["name"], "%g" % it["qty"], "%.2f" % it["cost"], "%.2f" % (it["qty"] * it["cost"])] for it in items]
    info = ["Supplier: " + r["supplier"]] + (["GSTIN: " + r["gstin"]] if r["gstin"] else [])
    return render_template_string(DOC_HTML, title="DEBIT NOTE (Purchase return)", no=r["dn_no"], date=r["date"], info=info,
                                  cols=["Item", "Qty", "Cost", "Amount"], lines=lines, totals=[("Total", "%.2f" % r["amount"])],
                                  note=r["note"], words=amount_words(r["amount"]), cfg=cfg(), css=PRINT_CSS)


@app.get("/print/po/<int:i>")
def po_print(i):
    try:
        o = load_po(i)
    except ApiError:
        abort(404)
    lines = [[it["name"], it["sku"], "%g %s" % (it["qty"], it["unit"]), "%.2f" % it["cost"], "%.2f" % (it["qty"] * it["cost"])] for it in o["items"]]
    info = ["To: %s %s" % (o["supplier"], o["supplier_phone"] or ""), o["supplier_address"] or ""] + \
           (["Expected delivery: " + o["expected"]] if o["expected"] else [])
    return render_template_string(DOC_HTML, title="PURCHASE ORDER", no="PO-%d" % o["id"], date=o["date"], info=[x for x in info if x],
                                  cols=["Item", "SKU", "Qty", "Rate", "Amount"], lines=lines, totals=[("Estimated total", "%.2f" % o["total"])],
                                  note=o["note"], words="", cfg=cfg(), css=PRINT_CSS, wide=True)


@app.get("/print/transfer/<int:i>")
def transfer_print(i):
    t = one("""SELECT t.*, f.name fn, f.address fa, w.name tn, w.address ta FROM transfers t LEFT JOIN warehouses f ON f.id=t.from_wid
               LEFT JOIN warehouses w ON w.id=t.to_wid WHERE t.id=?""", (i,))
    if not t:
        abort(404)
    items = rows("SELECT i.*, p.name, p.unit FROM transfer_items i LEFT JOIN products p ON p.id=i.product_id WHERE transfer_id=? ORDER BY p.name", (i,))
    lines = [[it["name"], it["batch_no"] or "-", it["expiry"] or "-", "%g %s" % (it["qty"], it["unit"]), "%.2f" % (it["qty"] * it["cost"])] for it in items]
    info = ["From: %s %s" % (t["fn"], t["fa"] or ""), "To: %s %s" % (t["tn"], t["ta"] or "")]
    return render_template_string(DOC_HTML, title="STOCK TRANSFER CHALLAN", no="TRF-%d" % i, date=t["date"], info=info,
                                  cols=["Item", "Batch", "Expiry", "Qty", "Value"], lines=lines,
                                  totals=[("Total value (at cost)", "%.2f" % sum(x["qty"] * x["cost"] for x in items))],
                                  note=t["note"], words="", cfg=cfg(), css=PRINT_CSS, wide=True)


@app.get("/print/labels")
def labels():
    ids = [int(x) for x in re.findall(r"\d+", request.args.get("ids", ""))][:500]
    copies = max(1, min(100, int(num(request.args.get("copies"), 1))))
    out = []
    for p in rows("SELECT * FROM products WHERE active=1 AND id IN (%s) ORDER BY name" % ",".join("?" * len(ids)), ids) if ids else []:
        code = p["barcode"] or p["sku"]
        p.update(code=code, svg=barcode_svg(code))
        out += [p] * copies
    return render_template_string(LABELS_HTML, labels=out, shop=cfg()["shop_name"])


# ---------------------------------------------------------------- dashboard
@app.get("/api/dashboard")
def dashboard():
    t = today()
    month = t[:7]
    sold = "status='completed'"
    month_profit = val("""SELECT SUM(i.taxable - i.qty*i.cost) FROM sale_items i JOIN sales s ON s.id=i.sale_id
                          WHERE s.status='completed' AND substr(s.date,1,7)=?""", (month,))
    ret_profit = val("""SELECT SUM(ri.taxable - CASE WHEN r.restock=1 THEN ri.qty*ri.cost ELSE 0 END) FROM sale_return_items ri
                        JOIN sale_returns r ON r.id=ri.return_id WHERE substr(r.date,1,7)=?""", (month,))
    month_exp = val("SELECT SUM(amount) FROM expenses WHERE substr(date,1,7)=?", (month,))
    d = {
        "today_sales": one("SELECT COALESCE(SUM(total),0) v, COUNT(*) n FROM sales WHERE %s AND date(date)=?" % sold, (t,)),
        "month_sales": one("SELECT COALESCE(SUM(total),0) v, COUNT(*) n FROM sales WHERE %s AND substr(date,1,7)=?" % sold, (month,)),
        "month_profit": r2(month_profit - ret_profit),
        "month_expenses": r2(month_exp),
        "month_net_profit": r2(month_profit - ret_profit - month_exp),
        "month_returns": val("SELECT ROUND(SUM(amount),2) FROM sale_returns WHERE substr(date,1,7)=?", (month,)),
        "today_modes": rows("""SELECT sp.mode, ROUND(SUM(sp.amount),2) v FROM sale_payments sp JOIN sales s ON s.id=sp.sale_id
                               WHERE s.status='completed' AND date(s.date)=? GROUP BY sp.mode""", (t,)),
        "today_credit": val("SELECT ROUND(SUM(total-paid),2) FROM sales WHERE status='completed' AND date(date)=?", (t,)),
        "stock_value": val("SELECT SUM(b.qty*b.cost) FROM batches b JOIN products p ON p.id=b.product_id AND p.active=1 WHERE b.qty>0"),
        "low_stock": rows("SELECT id,name,stock,reorder,unit FROM products WHERE active=1 AND stock<=reorder ORDER BY stock-reorder LIMIT 10"),
        "low_stock_count": val("SELECT COUNT(*) FROM products WHERE active=1 AND stock<=reorder"),
        "expiring": rows("""SELECT p.id, p.name, b.expiry, ROUND(b.qty,3) stock, p.unit, b.batch_no, w.name warehouse FROM batches b
                            JOIN products p ON p.id=b.product_id AND p.active=1 JOIN warehouses w ON w.id=b.warehouse_id
                            WHERE b.expiry<>'' AND b.qty>0.0000001 AND b.expiry<=? ORDER BY b.expiry LIMIT 10""",
                         ((datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d"),)),
        "customer_dues": val("SELECT SUM(balance) FROM customers WHERE active=1 AND balance>0"),
        "supplier_dues": val("SELECT SUM(balance) FROM suppliers WHERE active=1 AND balance>0"),
        "top_products": rows("""SELECT i.name, ROUND(SUM(i.qty),2) qty, ROUND(SUM(i.line_total),2) amount FROM sale_items i JOIN sales s ON s.id=i.sale_id
                                WHERE s.status='completed' AND substr(s.date,1,7)=? GROUP BY i.product_id ORDER BY amount DESC LIMIT 5""", (month,)),
        "top_debtors": rows("SELECT id,name,phone,balance FROM customers WHERE active=1 AND balance>0.005 ORDER BY balance DESC LIMIT 5"),
        "open_pos": val("SELECT COUNT(*) FROM purchase_orders WHERE status='open'"),
        "register": one("SELECT id, opened_at, opening FROM registers WHERE status='open' ORDER BY id DESC LIMIT 1"),
    }
    days = [(datetime.now() - timedelta(days=n)).strftime("%Y-%m-%d") for n in range(13, -1, -1)]
    by = {r["d"]: r["v"] for r in rows("SELECT date(date) d, SUM(total) v FROM sales WHERE status='completed' AND date(date)>=? GROUP BY d", (days[0],))}
    d["last14"] = [{"date": x, "total": round(by.get(x, 0), 2)} for x in days]
    return jsonify(d)


# ---------------------------------------------------------------- reports
def _returns_by(group_sql, fr, to, extra_join=""):
    return {r["k"]: r for r in rows("""SELECT %s k, SUM(ri.qty) q, SUM(ri.amount) a, SUM(ri.taxable) t, SUM(ri.gst_amt) g,
                                       SUM(ri.taxable - CASE WHEN r.restock=1 THEN ri.qty*ri.cost ELSE 0 END) p
                                       FROM sale_return_items ri JOIN sale_returns r ON r.id=ri.return_id %s
                                       WHERE date(r.date)>=? AND date(r.date)<=? GROUP BY k""" % (group_sql, extra_join), (fr, to))}


@app.get("/api/reports/<kind>")
def report(kind):
    fr = request.args.get("from") or "1970-01-01"
    to = request.args.get("to") or "2999-12-31"
    ok = "s.status='completed' AND date(s.date)>=? AND date(s.date)<=?"
    z = {"q": 0, "a": 0, "t": 0, "g": 0, "p": 0}
    if kind == "sales_daily":
        cols = ["Date", "Invoices", "Taxable", "GST", "Discount", "Total", "Returns", "Net"]
        ret = {r["d"]: r["a"] for r in rows("SELECT date(date) d, SUM(amount) a FROM sale_returns WHERE date(date)>=? AND date(date)<=? GROUP BY d", (fr, to))}
        data = rows("""SELECT date(s.date) d, COUNT(*) n, ROUND(SUM(taxable),2) t, ROUND(SUM(gst),2) g, ROUND(SUM(discount+points_value),2) di, ROUND(SUM(total),2) tt
                       FROM sales s WHERE %s GROUP BY d ORDER BY d DESC""" % ok, (fr, to))
        out = [[r["d"], r["n"], r["t"], r["g"], r["di"], r["tt"], r2(ret.get(r["d"], 0)), r2(r["tt"] - ret.get(r["d"], 0))] for r in data]
    elif kind == "sales_product":
        cols = ["Product", "Qty sold", "Qty returned", "Net revenue", "Profit (ex-GST)"]
        ret = _returns_by("ri.product_id", fr, to)
        data = rows("""SELECT i.product_id k, i.name, SUM(i.qty) q, SUM(i.line_total) a, SUM(i.taxable-i.qty*i.cost) p
                       FROM sale_items i JOIN sales s ON s.id=i.sale_id WHERE %s GROUP BY i.product_id ORDER BY a DESC""" % ok, (fr, to))
        out = [[r["name"], r2(r["q"]), r2(ret.get(r["k"], z)["q"]), r2(r["a"] - ret.get(r["k"], z)["a"]), r2(r["p"] - ret.get(r["k"], z)["p"])] for r in data]
    elif kind == "sales_category":
        cols = ["Category", "Qty sold", "Revenue", "Profit (ex-GST)"]
        data = rows("""SELECT COALESCE(NULLIF(p.category,''),'(none)') c, ROUND(SUM(i.qty),2) q, ROUND(SUM(i.line_total),2) a, ROUND(SUM(i.taxable-i.qty*i.cost),2) pr
                       FROM sale_items i JOIN sales s ON s.id=i.sale_id LEFT JOIN products p ON p.id=i.product_id WHERE %s GROUP BY c ORDER BY a DESC""" % ok, (fr, to))
        out = [[r["c"], r["q"], r["a"], r["pr"]] for r in data]
    elif kind == "sales_cashier":
        cols = ["Cashier", "Invoices", "Total", "Discount given"]
        data = rows("""SELECT COALESCE(u.username,'-') c, COUNT(*) n, ROUND(SUM(s.total),2) t, ROUND(SUM(s.discount),2) di FROM sales s
                       LEFT JOIN users u ON u.id=s.user_id WHERE %s GROUP BY c ORDER BY t DESC""" % ok, (fr, to))
        out = [[r["c"], r["n"], r["t"], r["di"]] for r in data]
    elif kind == "sales_hourly":
        cols = ["Hour", "Invoices", "Total"]
        data = rows("SELECT substr(s.date,12,2) h, COUNT(*) n, ROUND(SUM(total),2) t FROM sales s WHERE %s GROUP BY h ORDER BY h" % ok, (fr, to))
        out = [["%s:00 - %s:59" % (r["h"], r["h"]), r["n"], r["t"]] for r in data]
    elif kind == "payment_modes":
        cols = ["Mode", "Amount"]
        data = rows("""SELECT sp.mode m, ROUND(SUM(sp.amount),2) a FROM sale_payments sp JOIN sales s ON s.id=sp.sale_id WHERE %s
                       GROUP BY m ORDER BY a DESC""" % ok, (fr, to))
        out = [[r["m"].upper(), r["a"]] for r in data]
        out.append(["CREDIT (udhaar)", val("SELECT ROUND(SUM(total-paid),2) FROM sales s WHERE %s" % ok, (fr, to))])
        out.append(["Refunds (cash/UPI)", -val("SELECT ROUND(SUM(amount),2) FROM sale_returns WHERE refund_mode<>'adjust' AND date(date)>=? AND date(date)<=?", (fr, to))])
    elif kind == "gst":
        cols = ["GST %", "Taxable value", "CGST", "SGST", "Total GST"]
        ret = _returns_by("ri.gst", fr, to)
        data = rows("""SELECT i.gst k, SUM(i.taxable) t, SUM(i.gst_amt) a FROM sale_items i JOIN sales s ON s.id=i.sale_id
                       WHERE %s GROUP BY i.gst ORDER BY i.gst""" % ok, (fr, to))
        out = []
        for r in data:
            t, a = r["t"] - ret.get(r["k"], z)["t"], r["a"] - ret.get(r["k"], z)["g"]
            out.append([r["k"], r2(t), r2(a / 2), r2(a / 2), r2(a)])
    elif kind == "gst_hsn":
        cols = ["HSN", "GST %", "Qty", "Taxable value", "CGST", "SGST", "Total GST"]
        data = rows("""SELECT COALESCE(NULLIF(i.hsn,''),'-') h, i.gst r, SUM(i.qty) q, SUM(i.taxable) t, SUM(i.gst_amt) a
                       FROM sale_items i JOIN sales s ON s.id=i.sale_id WHERE %s GROUP BY h, r ORDER BY h""" % ok, (fr, to))
        out = [[r["h"], r["r"], r2(r["q"]), r2(r["t"]), r2(r["a"] / 2), r2(r["a"] / 2), r2(r["a"])] for r in data]
    elif kind == "pnl":
        cols = ["Particulars", "Amount"]
        gross = val("SELECT SUM(total) FROM sales s WHERE %s" % ok, (fr, to))
        taxable = val("SELECT SUM(taxable) FROM sales s WHERE %s" % ok, (fr, to))
        gst = val("SELECT SUM(gst) FROM sales s WHERE %s" % ok, (fr, to))
        disc = val("SELECT SUM(discount+points_value) FROM sales s WHERE %s" % ok, (fr, to))
        cogs = val("SELECT SUM(i.qty*i.cost) FROM sale_items i JOIN sales s ON s.id=i.sale_id WHERE %s" % ok, (fr, to))
        rt = val("SELECT SUM(ri.taxable) FROM sale_return_items ri JOIN sale_returns r ON r.id=ri.return_id WHERE date(r.date)>=? AND date(r.date)<=?", (fr, to))
        rc = val("""SELECT SUM(ri.qty*ri.cost) FROM sale_return_items ri JOIN sale_returns r ON r.id=ri.return_id
                    WHERE r.restock=1 AND date(r.date)>=? AND date(r.date)<=?""", (fr, to))
        exp = rows("SELECT category, ROUND(SUM(amount),2) a FROM expenses WHERE date>=? AND date<=? GROUP BY category ORDER BY a DESC", (fr, to))
        tot_exp = sum(e["a"] for e in exp)
        net_sales = taxable - rt
        gp = net_sales - (cogs - rc)
        out = [["Gross sales (incl. GST)", r2(gross)], ["  Discounts & points given", r2(disc)], ["  GST collected", r2(gst)],
               ["Sales (ex-GST)", r2(taxable)], ["  Less: returns (ex-GST)", r2(-rt)], ["Net sales", r2(net_sales)],
               ["Cost of goods sold", r2(-(cogs - rc))], ["GROSS PROFIT", r2(gp)],
               ["Gross margin %", round(gp / net_sales * 100, 2) if net_sales else 0]]
        out += [["  Expense: " + e["category"], -e["a"]] for e in exp]
        out += [["Total expenses", r2(-tot_exp)], ["NET PROFIT", r2(gp - tot_exp)]]
    elif kind == "expenses":
        cols = ["Category", "Entries", "Amount"]
        data = rows("SELECT category c, COUNT(*) n, ROUND(SUM(amount),2) a FROM expenses WHERE date>=? AND date<=? GROUP BY c ORDER BY a DESC", (fr, to))
        out = [[r["c"], r["n"], r["a"]] for r in data]
    elif kind == "purchases":
        cols = ["Date", "Purchase", "Supplier", "Bill no", "Total", "Paid", "Due"]
        data = rows("""SELECT pu.*, s.name sn FROM purchases pu LEFT JOIN suppliers s ON s.id=pu.supplier_id
                       WHERE pu.date>=? AND pu.date<=? ORDER BY pu.date DESC""", (fr, to))
        out = [[r["date"], "PUR-%d" % r["id"], r["sn"], r["bill_no"], r["total"], r["paid"], r2(r["total"] - r["paid"])] for r in data]
    elif kind == "returns":
        cols = ["Date", "Credit note", "Invoice", "Customer", "Refund", "Restocked", "Amount"]
        data = rows("""SELECT r.*, s.invoice_no, c.name cn FROM sale_returns r LEFT JOIN sales s ON s.id=r.sale_id LEFT JOIN customers c ON c.id=s.customer_id
                       WHERE date(r.date)>=? AND date(r.date)<=? ORDER BY r.id DESC""", (fr, to))
        out = [[r["date"], r["cn_no"], r["invoice_no"], r["cn"] or "Walk-in", r["refund_mode"], "Yes" if r["restock"] else "No", r["amount"]] for r in data]
    elif kind == "daybook":
        cols = ["Time", "Type", "Ref", "Party", "Mode", "In", "Out"]
        data = rows("""
          SELECT s.date t, 'Sale' ty, s.invoice_no ref, COALESCE(c.name,'Walk-in') party, sp.mode m, sp.amount i, 0 o
            FROM sale_payments sp JOIN sales s ON s.id=sp.sale_id LEFT JOIN customers c ON c.id=s.customer_id WHERE %s
          UNION ALL SELECT r.date, 'Sale return', r.cn_no, COALESCE(c.name,'Walk-in'), r.refund_mode, 0, r.amount
            FROM sale_returns r JOIN sales s ON s.id=r.sale_id LEFT JOIN customers c ON c.id=s.customer_id
            WHERE r.refund_mode<>'adjust' AND date(r.date)>=? AND date(r.date)<=?
          UNION ALL SELECT p.date, CASE WHEN p.party_type='customers' THEN 'Payment received' ELSE 'Payment to supplier' END, 'PAY-'||p.id,
            COALESCE(c.name, su.name), p.mode, CASE WHEN p.party_type='customers' THEN p.amount ELSE 0 END, CASE WHEN p.party_type='suppliers' THEN p.amount ELSE 0 END
            FROM payments p LEFT JOIN customers c ON p.party_type='customers' AND c.id=p.party_id
            LEFT JOIN suppliers su ON p.party_type='suppliers' AND su.id=p.party_id WHERE date(p.date)>=? AND date(p.date)<=?
          UNION ALL SELECT pu.created_at, 'Purchase (paid)', 'PUR-'||pu.id, su.name, pu.paid_mode, 0, pu.paid
            FROM purchases pu LEFT JOIN suppliers su ON su.id=pu.supplier_id WHERE pu.paid>0 AND pu.date>=? AND pu.date<=?
          UNION ALL SELECT r.date, 'Supplier refund', r.dn_no, su.name, r.refund_mode, r.amount, 0
            FROM purchase_returns r LEFT JOIN suppliers su ON su.id=r.supplier_id WHERE r.refund_mode<>'adjust' AND date(r.date)>=? AND date(r.date)<=?
          UNION ALL SELECT e.date||' '||substr(e.created_at,12), 'Expense', e.category, e.note, e.mode, 0, e.amount
            FROM expenses e WHERE e.date>=? AND e.date<=?
          ORDER BY 1""" % ok, (fr, to) * 6)
        out = [[r["t"], r["ty"], r["ref"], r["party"], (r["m"] or "").upper(), r["i"] or "", r["o"] or ""] for r in data]
        tin, tout = sum(r["i"] or 0 for r in data), sum(r["o"] or 0 for r in data)
        out.append(["", "TOTAL", "", "", "", r2(tin), r2(tout)])
    elif kind == "stock_valuation":
        cols = ["Product", "Category", "Stock", "Unit", "Cost", "Value (cost)", "Value (MRP)"]
        data = rows("""SELECT name,category,stock,unit,cost,
                       ROUND((SELECT COALESCE(SUM(qty*cost),0) FROM batches WHERE product_id=p.id AND qty>0),2) v, ROUND(stock*mrp,2) vm
                       FROM products p WHERE active=1 ORDER BY v DESC""")
        out = [[r["name"], r["category"], r["stock"], r["unit"], r["cost"], r["v"], r["vm"]] for r in data]
        out.append(["TOTAL", "", "", "", "", r2(sum(r["v"] for r in data)), r2(sum(r["vm"] for r in data))])
    elif kind == "dead_stock":
        cols = ["Product", "Stock", "Value (cost)", "Last sold"]
        data = rows("""SELECT p.name, p.stock, ROUND(p.stock*p.cost,2) v,
                       (SELECT MAX(s.date) FROM sale_items i JOIN sales s ON s.id=i.sale_id WHERE i.product_id=p.id AND s.status='completed') ls
                       FROM products p WHERE p.active=1 AND p.stock>0 AND p.id NOT IN
                       (SELECT i.product_id FROM sale_items i JOIN sales s ON s.id=i.sale_id WHERE %s) ORDER BY v DESC""" % ok, (fr, to))
        out = [[r["name"], r["stock"], r["v"], r["ls"] or "Never"] for r in data]
    elif kind == "low_stock":
        cols = ["Product", "Stock", "Reorder level", "Unit"]
        data = rows("SELECT name,stock,reorder,unit FROM products WHERE active=1 AND stock<=reorder ORDER BY stock")
        out = [[r["name"], r["stock"], r["reorder"], r["unit"]] for r in data]
    elif kind in ("expiry", "batches"):
        cols = ["Product", "Godown", "Batch", "Expiry", "Days left", "Qty", "Value (cost)"]
        data = rows("""SELECT p.name, w.name wn, b.batch_no, b.expiry, ROUND(b.qty,3) q, ROUND(b.qty*b.cost,2) v,
                       CASE WHEN b.expiry<>'' THEN CAST(julianday(b.expiry)-julianday('now','localtime') AS INTEGER) END dl
                       FROM batches b JOIN products p ON p.id=b.product_id AND p.active=1 JOIN warehouses w ON w.id=b.warehouse_id
                       WHERE b.qty>0.0000001 %s ORDER BY CASE WHEN b.expiry='' THEN 1 ELSE 0 END, b.expiry, p.name"""
                    % ("AND b.expiry<>''" if kind == "expiry" else ""))
        out = [[r["name"], r["wn"], r["batch_no"] or "-", r["expiry"] or "-", "" if r["dl"] is None else r["dl"], r["q"], r["v"]] for r in data]
    elif kind == "stock_godown":
        whs = rows("SELECT id, name FROM warehouses WHERE active=1 ORDER BY is_default DESC, name")
        cols = ["Product", "Unit"] + [w["name"] for w in whs] + ["Total"]
        qty = {(r["product_id"], r["warehouse_id"]): r["q"] for r in rows(
            "SELECT product_id, warehouse_id, ROUND(SUM(qty),3) q FROM batches GROUP BY product_id, warehouse_id")}
        out = [[p["name"], p["unit"]] + [qty.get((p["id"], w["id"]), 0) for w in whs] + [p["stock"]]
               for p in rows("SELECT id, name, unit, stock FROM products WHERE active=1 ORDER BY name")]
    elif kind == "transfers":
        cols = ["Date", "Transfer", "From", "To", "Product", "Batch", "Qty", "Value"]
        data = rows("""SELECT t.date, t.id, f.name fn, w.name tn, p.name, i.batch_no, i.qty, ROUND(i.qty*i.cost,2) v FROM transfer_items i
                       JOIN transfers t ON t.id=i.transfer_id LEFT JOIN warehouses f ON f.id=t.from_wid LEFT JOIN warehouses w ON w.id=t.to_wid
                       LEFT JOIN products p ON p.id=i.product_id WHERE date(t.date)>=? AND date(t.date)<=? ORDER BY t.id DESC""", (fr, to))
        out = [[r["date"], "TRF-%d" % r["id"], r["fn"], r["tn"], r["name"], r["batch_no"] or "-", r["qty"], r["v"]] for r in data]
    elif kind == "customer_dues":
        cols = ["Customer", "Phone", "Outstanding", "Credit limit", "Points"]
        data = rows("SELECT name,phone,balance,credit_limit,points FROM customers WHERE active=1 AND balance>0.005 ORDER BY balance DESC")
        out = [[r["name"], r["phone"], r["balance"], r["credit_limit"] or "-", r["points"]] for r in data]
    elif kind == "top_customers":
        cols = ["Customer", "Phone", "Invoices", "Total spent", "Last visit"]
        data = rows("""SELECT c.name, c.phone, COUNT(*) n, ROUND(SUM(s.total),2) t, MAX(s.date) lv FROM sales s JOIN customers c ON c.id=s.customer_id
                       WHERE %s GROUP BY c.id ORDER BY t DESC LIMIT 100""" % ok, (fr, to))
        out = [[r["name"], r["phone"], r["n"], r["t"], r["lv"]] for r in data]
    elif kind == "supplier_dues":
        cols = ["Supplier", "Phone", "Payable"]
        data = rows("SELECT name,phone,balance FROM suppliers WHERE active=1 AND balance>0.005 ORDER BY balance DESC")
        out = [[r["name"], r["phone"], r["balance"]] for r in data]
    else:
        raise ApiError("Unknown report", 404)
    return jsonify(columns=cols, rows=out)


init_master()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    print("Grocery ERP running at http://localhost:%d  (login: admin / admin123)" % port)
    app.run(host="0.0.0.0", port=port, debug=False)
