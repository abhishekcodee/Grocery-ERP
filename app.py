"""Grocery ERP - Flask + SQLite. Run: python app.py  ->  http://localhost:5000
Default login: admin / admin123 (change it in Settings)."""
import os
import secrets
import sqlite3
from datetime import datetime, timedelta
from functools import wraps

from flask import (Flask, abort, g, jsonify, render_template_string, request,
                   send_from_directory, session)
from werkzeug.security import check_password_hash, generate_password_hash

BASE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get("ERP_DB", os.path.join(BASE, "grocery.db"))

app = Flask(__name__, static_folder=os.path.join(BASE, "static"), static_url_path="/static")


def _secret():
    if os.environ.get("SECRET_KEY"):
        return os.environ["SECRET_KEY"]
    p = os.path.join(BASE, ".secret")
    if not os.path.exists(p):
        with open(p, "w") as f:
            f.write(secrets.token_hex(32))
    with open(p) as f:
        return f.read().strip()


app.secret_key = _secret()
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SESSION_COOKIE_SECURE"] = bool(os.environ.get("RENDER"))  # https-only cookie in production
app.config["SESSION_COOKIE_HTTPONLY"] = True

SCHEMA = """
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS products(
  id INTEGER PRIMARY KEY, sku TEXT UNIQUE, barcode TEXT, name TEXT NOT NULL, category TEXT DEFAULT '',
  unit TEXT DEFAULT 'pcs', mrp REAL DEFAULT 0, cost REAL DEFAULT 0, price REAL NOT NULL DEFAULT 0,
  gst REAL DEFAULT 0, stock REAL DEFAULT 0, reorder REAL DEFAULT 0, expiry TEXT DEFAULT '', active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS suppliers(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT DEFAULT '', email TEXT DEFAULT '',
  address TEXT DEFAULT '', gstin TEXT DEFAULT '', balance REAL DEFAULT 0, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS customers(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT DEFAULT '',
  address TEXT DEFAULT '', balance REAL DEFAULT 0, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS purchases(id INTEGER PRIMARY KEY, bill_no TEXT, supplier_id INTEGER, date TEXT,
  total REAL, paid REAL, note TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS purchase_items(id INTEGER PRIMARY KEY, purchase_id INTEGER, product_id INTEGER,
  qty REAL, cost REAL, expiry TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS sales(id INTEGER PRIMARY KEY, invoice_no TEXT, date TEXT, customer_id INTEGER,
  subtotal REAL, discount REAL, taxable REAL, gst REAL, total REAL, paid REAL, payment_mode TEXT, status TEXT DEFAULT 'completed');
CREATE TABLE IF NOT EXISTS sale_items(id INTEGER PRIMARY KEY, sale_id INTEGER, product_id INTEGER, name TEXT,
  qty REAL, price REAL, gst REAL, line_total REAL, taxable REAL, gst_amt REAL, cost REAL DEFAULT 0);
CREATE TABLE IF NOT EXISTS stock_log(id INTEGER PRIMARY KEY, product_id INTEGER, change REAL, reason TEXT, ref TEXT, date TEXT);
CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY, party_type TEXT, party_id INTEGER, amount REAL, mode TEXT, date TEXT, note TEXT DEFAULT '');
CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(date);
CREATE INDEX IF NOT EXISTS idx_items_sale ON sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
"""


# ---------------------------------------------------------------- db helpers
def db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH, timeout=30, isolation_level=None)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys=ON")
    return g.db


@app.teardown_appcontext
def close_db(_):
    d = g.pop("db", None)
    if d is not None:
        d.close()


def rows(sql, args=()):
    return [dict(r) for r in db().execute(sql, args).fetchall()]


def one(sql, args=()):
    r = db().execute(sql, args).fetchone()
    return dict(r) if r else None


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


def init_db():
    c = sqlite3.connect(DB_PATH, isolation_level=None)
    c.executescript(SCHEMA)
    if not c.execute("SELECT 1 FROM users").fetchone():
        c.execute("INSERT INTO users(username,password_hash) VALUES(?,?)", ("admin", generate_password_hash("admin123")))
        for k, v in {"shop_name": "My Grocery Store", "shop_address": "Main Market Road", "shop_phone": "",
                     "shop_gstin": "", "invoice_footer": "Thank you! Visit again."}.items():
            c.execute("INSERT OR REPLACE INTO settings VALUES(?,?)", (k, v))
        seed(c)
    c.close()


def seed(c):
    sup = [("Fresh Farms Wholesale", "9876500001", "", "Market Yard", "", 0),
           ("Daily Needs Distributors", "9876500002", "", "Industrial Area", "", 0)]
    for s in sup:
        c.execute("INSERT INTO suppliers(name,phone,email,address,gstin,balance) VALUES(?,?,?,?,?,?)", s)
    c.execute("INSERT INTO customers(name,phone,address) VALUES('Sample Customer','9999900000','Near Temple')")
    items = [  # sku, barcode, name, cat, unit, mrp, cost, price, gst, stock, reorder
        ("RICE5", "8901001", "Basmati Rice 5kg", "Staples", "pack", 620, 520, 580, 5, 40, 10),
        ("ATTA5", "8901002", "Whole Wheat Atta 5kg", "Staples", "pack", 270, 225, 250, 0, 60, 15),
        ("SUGAR1", "8901003", "Sugar 1kg", "Staples", "kg", 50, 42, 48, 5, 80, 20),
        ("SALT1", "8901004", "Iodised Salt 1kg", "Staples", "pack", 28, 21, 26, 0, 70, 20),
        ("DAL1", "8901005", "Toor Dal 1kg", "Pulses", "kg", 170, 138, 160, 0, 45, 15),
        ("MOONG1", "8901006", "Moong Dal 1kg", "Pulses", "kg", 140, 112, 130, 0, 30, 10),
        ("OIL1", "8901007", "Sunflower Oil 1L", "Oils", "l", 160, 135, 150, 5, 50, 15),
        ("GHEE500", "8901008", "Cow Ghee 500ml", "Dairy", "pack", 340, 285, 320, 12, 25, 8),
        ("MILK500", "8901009", "Toned Milk 500ml", "Dairy", "pack", 28, 25, 27, 0, 100, 30),
        ("CURD400", "8901010", "Curd 400g", "Dairy", "pack", 35, 29, 33, 5, 40, 12),
        ("BUTTER100", "8901011", "Salted Butter 100g", "Dairy", "pack", 58, 50, 56, 12, 35, 10),
        ("BREAD", "8901012", "Sandwich Bread", "Bakery", "pack", 45, 37, 42, 0, 30, 10),
        ("TEA250", "8901013", "Tea Powder 250g", "Beverages", "pack", 130, 105, 122, 5, 40, 10),
        ("COFFEE50", "8901014", "Instant Coffee 50g", "Beverages", "pack", 165, 135, 155, 18, 20, 6),
        ("BISC", "8901015", "Glucose Biscuits", "Snacks", "pack", 10, 8, 10, 18, 150, 40),
        ("CHIPS", "8901016", "Potato Chips 52g", "Snacks", "pack", 20, 16, 20, 12, 90, 25),
        ("NOODLE", "8901017", "Instant Noodles", "Snacks", "pack", 14, 11, 14, 12, 120, 30),
        ("SOAP", "8901018", "Bath Soap 100g", "Personal Care", "pcs", 45, 36, 42, 18, 60, 20),
        ("TOOTH", "8901019", "Toothpaste 100g", "Personal Care", "pcs", 75, 60, 70, 18, 45, 15),
        ("DETER1", "8901020", "Detergent Powder 1kg", "Household", "pack", 120, 95, 112, 18, 35, 10),
        ("ONION", "", "Onion", "Vegetables", "kg", 40, 28, 36, 0, 60, 20),
        ("POTATO", "", "Potato", "Vegetables", "kg", 30, 20, 28, 0, 80, 25),
        ("TOMATO", "", "Tomato", "Vegetables", "kg", 50, 32, 44, 0, 8, 15),
        ("BANANA", "", "Banana", "Fruits", "kg", 60, 40, 55, 0, 25, 8),
        ("EGGS6", "8901025", "Eggs (6 pcs)", "Dairy", "pack", 55, 46, 52, 0, 40, 12),
    ]
    ts = now()
    for sku, bc, name, cat, unit, mrp, cost, price, gst, stock, reorder in items:
        cur = c.execute("INSERT INTO products(sku,barcode,name,category,unit,mrp,cost,price,gst,stock,reorder) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                        (sku, bc, name, cat, unit, mrp, cost, price, gst, stock, reorder))
        c.execute("INSERT INTO stock_log(product_id,change,reason,ref,date) VALUES(?,?,?,?,?)",
                  (cur.lastrowid, stock, "Opening stock", "", ts))


# ---------------------------------------------------------------- auth
@app.before_request
def guard():
    p = request.path
    if p.startswith("/api/") and p != "/api/login" and "uid" not in session:
        return jsonify(error="Login required"), 401
    if p.startswith("/invoice/") and "uid" not in session:
        return "Login required. Open the app and sign in first.", 401


@app.post("/api/login")
def login():
    d = request.get_json(silent=True) or {}
    u = one("SELECT * FROM users WHERE username=?", (str(d.get("username", "")).strip(),))
    if not u or not check_password_hash(u["password_hash"], str(d.get("password", ""))):
        raise ApiError("Wrong username or password", 401)
    session["uid"] = u["id"]
    session["user"] = u["username"]
    session.permanent = True
    return jsonify(user=u["username"])


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@app.get("/api/me")
def me():
    return jsonify(user=session.get("user"))


@app.post("/api/change-password")
def change_password():
    d = request.get_json(silent=True) or {}
    u = one("SELECT * FROM users WHERE id=?", (session["uid"],))
    if not check_password_hash(u["password_hash"], str(d.get("old", ""))):
        raise ApiError("Current password is wrong")
    if len(str(d.get("new", ""))) < 6:
        raise ApiError("New password must be at least 6 characters")
    db().execute("UPDATE users SET password_hash=? WHERE id=?", (generate_password_hash(d["new"]), u["id"]))
    return jsonify(ok=True)


@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


# ---------------------------------------------------------------- settings
@app.get("/api/settings")
def get_settings():
    return jsonify({r["key"]: r["value"] for r in rows("SELECT * FROM settings")})


@app.put("/api/settings")
def put_settings():
    d = request.get_json(silent=True) or {}
    for k in ("shop_name", "shop_address", "shop_phone", "shop_gstin", "invoice_footer"):
        if k in d:
            db().execute("INSERT OR REPLACE INTO settings VALUES(?,?)", (k, str(d[k])))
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
    return dict(name=name, sku=str(d.get("sku", "")).strip() or None, barcode=str(d.get("barcode", "")).strip(),
                category=str(d.get("category", "")).strip(), unit=str(d.get("unit", "pcs")).strip() or "pcs",
                mrp=mrp, cost=cost, price=price, gst=gst, reorder=num(d.get("reorder")),
                expiry=str(d.get("expiry", "") or "").strip())


@app.get("/api/products")
def products_list():
    q = request.args.get("q", "").strip()
    sql, args = "SELECT * FROM products WHERE active=1", []
    if q:
        sql += " AND (name LIKE ? OR sku LIKE ? OR barcode LIKE ? OR category LIKE ?)"
        args += ["%" + q + "%"] * 4
    if request.args.get("low"):
        sql += " AND stock <= reorder"
    return jsonify(rows(sql + " ORDER BY name", args))


@app.post("/api/products")
def products_create():
    p = product_payload(request.get_json(silent=True) or {})
    stock = num((request.get_json(silent=True) or {}).get("stock"))
    with Tx():
        cur = db().execute(
            "INSERT INTO products(sku,barcode,name,category,unit,mrp,cost,price,gst,stock,reorder,expiry) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
            (p["sku"], p["barcode"], p["name"], p["category"], p["unit"], p["mrp"], p["cost"], p["price"], p["gst"], stock, p["reorder"], p["expiry"]))
        pid = cur.lastrowid
        if not p["sku"]:
            db().execute("UPDATE products SET sku=? WHERE id=?", ("P%05d" % pid, pid))
        if stock:
            db().execute("INSERT INTO stock_log(product_id,change,reason,ref,date) VALUES(?,?,?,?,?)", (pid, stock, "Opening stock", "", now()))
    return jsonify(one("SELECT * FROM products WHERE id=?", (pid,))), 201


@app.put("/api/products/<int:pid>")
def products_update(pid):
    if not one("SELECT id FROM products WHERE id=? AND active=1", (pid,)):
        raise ApiError("Product not found", 404)
    p = product_payload(request.get_json(silent=True) or {})
    if not p["sku"]:
        p["sku"] = "P%05d" % pid
    db().execute("UPDATE products SET sku=?,barcode=?,name=?,category=?,unit=?,mrp=?,cost=?,price=?,gst=?,reorder=?,expiry=? WHERE id=?",
                 (p["sku"], p["barcode"], p["name"], p["category"], p["unit"], p["mrp"], p["cost"], p["price"], p["gst"], p["reorder"], p["expiry"], pid))
    return jsonify(one("SELECT * FROM products WHERE id=?", (pid,)))


@app.delete("/api/products/<int:pid>")
def products_delete(pid):
    # soft delete keeps old invoices/purchases intact; free the SKU so it can be reused
    db().execute("UPDATE products SET active=0, sku=sku||'~del'||id WHERE id=?", (pid,))
    return jsonify(ok=True)


@app.post("/api/stock/adjust")
def stock_adjust():
    d = request.get_json(silent=True) or {}
    change = num(d.get("change"))
    if change == 0:
        raise ApiError("Change cannot be zero")
    with Tx():
        p = one("SELECT * FROM products WHERE id=? AND active=1", (d.get("product_id"),))
        if not p:
            raise ApiError("Product not found", 404)
        if p["stock"] + change < 0:
            raise ApiError("Stock cannot go below zero (have %g)" % p["stock"])
        db().execute("UPDATE products SET stock=stock+? WHERE id=?", (change, p["id"]))
        db().execute("INSERT INTO stock_log(product_id,change,reason,ref,date) VALUES(?,?,?,?,?)",
                     (p["id"], change, str(d.get("reason") or "Adjustment"), "", now()))
    return jsonify(one("SELECT * FROM products WHERE id=?", (p["id"],)))


@app.get("/api/stock/log")
def stock_log():
    return jsonify(rows("""SELECT l.*, p.name FROM stock_log l LEFT JOIN products p ON p.id=l.product_id
                           ORDER BY l.id DESC LIMIT 300"""))


# ---------------------------------------------------------------- suppliers & customers
def party_routes(table, extra):
    base = "/api/" + table

    def lst():
        q = request.args.get("q", "").strip()
        sql, args = "SELECT * FROM %s WHERE active=1" % table, []
        if q:
            sql += " AND (name LIKE ? OR phone LIKE ?)"
            args = ["%" + q + "%"] * 2
        return jsonify(rows(sql + " ORDER BY name", args))

    def payload():
        d = request.get_json(silent=True) or {}
        name = str(d.get("name", "")).strip()
        if not name:
            raise ApiError("Name is required")
        return d, name

    def create():
        d, name = payload()
        cols = ["name", "phone", "address"] + extra
        cur = db().execute("INSERT INTO %s(%s) VALUES(%s)" % (table, ",".join(cols), ",".join("?" * len(cols))),
                           [name] + [str(d.get(c, "")).strip() for c in cols[1:]])
        return jsonify(one("SELECT * FROM %s WHERE id=?" % table, (cur.lastrowid,))), 201

    def update(i):
        d, name = payload()
        cols = ["name", "phone", "address"] + extra
        db().execute("UPDATE %s SET %s WHERE id=?" % (table, ",".join(c + "=?" for c in cols)),
                     [name] + [str(d.get(c, "")).strip() for c in cols[1:]] + [i])
        return jsonify(one("SELECT * FROM %s WHERE id=?" % table, (i,)))

    def delete(i):
        p = one("SELECT balance FROM %s WHERE id=?" % table, (i,))
        if p and abs(p["balance"]) > 0.005:
            raise ApiError("Cannot delete: outstanding balance of %.2f" % p["balance"])
        db().execute("UPDATE %s SET active=0 WHERE id=?" % table, (i,))
        return jsonify(ok=True)

    def pay(i):
        d = request.get_json(silent=True) or {}
        amt = r2(num(d.get("amount")))
        if amt <= 0:
            raise ApiError("Amount must be positive")
        with Tx():
            p = one("SELECT * FROM %s WHERE id=?" % table, (i,))
            if not p:
                raise ApiError("Not found", 404)
            if amt > p["balance"] + 0.005:
                raise ApiError("Amount exceeds outstanding balance of %.2f" % p["balance"])
            db().execute("UPDATE %s SET balance=ROUND(balance-?,2) WHERE id=?" % table, (amt, i))
            db().execute("INSERT INTO payments(party_type,party_id,amount,mode,date,note) VALUES(?,?,?,?,?,?)",
                         (table, i, amt, str(d.get("mode") or "cash"), now(), str(d.get("note") or "")))
        return jsonify(one("SELECT * FROM %s WHERE id=?" % table, (i,)))

    def ledger(i):
        return jsonify(rows("SELECT * FROM payments WHERE party_type=? AND party_id=? ORDER BY id DESC", (table, i)))

    app.add_url_rule(base, table + "_list", lst, methods=["GET"])
    app.add_url_rule(base, table + "_create", create, methods=["POST"])
    app.add_url_rule(base + "/<int:i>", table + "_update", update, methods=["PUT"])
    app.add_url_rule(base + "/<int:i>", table + "_delete", delete, methods=["DELETE"])
    app.add_url_rule(base + "/<int:i>/payment", table + "_pay", pay, methods=["POST"])
    app.add_url_rule(base + "/<int:i>/payments", table + "_ledger", ledger, methods=["GET"])


party_routes("suppliers", ["email", "gstin"])
party_routes("customers", [])


# ---------------------------------------------------------------- purchases
@app.post("/api/purchases")
def purchase_create():
    d = request.get_json(silent=True) or {}
    items = d.get("items") or []
    if not items:
        raise ApiError("Add at least one item")
    paid = r2(num(d.get("paid")))
    with Tx():
        sup = one("SELECT * FROM suppliers WHERE id=? AND active=1", (d.get("supplier_id"),))
        if not sup:
            raise ApiError("Select a supplier")
        lines, total = [], 0.0
        for it in items:
            p = one("SELECT * FROM products WHERE id=? AND active=1", (it.get("product_id"),))
            qty, cost = num(it.get("qty")), num(it.get("cost"))
            if not p:
                raise ApiError("Product not found")
            if qty <= 0 or cost < 0:
                raise ApiError("Invalid qty/cost for %s" % p["name"])
            lines.append((p, qty, cost, str(it.get("expiry") or "")))
            total += qty * cost
        total = r2(total)
        if paid < 0 or paid > total + 0.005:
            raise ApiError("Paid amount must be between 0 and the bill total (%.2f)" % total)
        cur = db().execute("INSERT INTO purchases(bill_no,supplier_id,date,total,paid,note) VALUES(?,?,?,?,?,?)",
                           (str(d.get("bill_no") or ""), sup["id"], str(d.get("date") or today()), total, paid, str(d.get("note") or "")))
        pid = cur.lastrowid
        for p, qty, cost, exp in lines:
            db().execute("INSERT INTO purchase_items(purchase_id,product_id,qty,cost,expiry) VALUES(?,?,?,?,?)", (pid, p["id"], qty, cost, exp))
            db().execute("UPDATE products SET stock=stock+?, cost=?, expiry=CASE WHEN ?<>'' THEN ? ELSE expiry END WHERE id=?",
                         (qty, cost, exp, exp, p["id"]))
            db().execute("INSERT INTO stock_log(product_id,change,reason,ref,date) VALUES(?,?,?,?,?)",
                         (p["id"], qty, "Purchase", "PUR-%d" % pid, now()))
        db().execute("UPDATE suppliers SET balance=ROUND(balance+?,2) WHERE id=?", (total - paid, sup["id"]))
    return jsonify(id=pid, total=total), 201


@app.get("/api/purchases")
def purchase_list():
    return jsonify(rows("""SELECT pu.*, s.name AS supplier FROM purchases pu LEFT JOIN suppliers s ON s.id=pu.supplier_id
                           ORDER BY pu.id DESC LIMIT 300"""))


@app.get("/api/purchases/<int:i>")
def purchase_get(i):
    p = one("SELECT pu.*, s.name AS supplier FROM purchases pu LEFT JOIN suppliers s ON s.id=pu.supplier_id WHERE pu.id=?", (i,))
    if not p:
        raise ApiError("Not found", 404)
    p["items"] = rows("SELECT i.*, pr.name FROM purchase_items i LEFT JOIN products pr ON pr.id=i.product_id WHERE purchase_id=?", (i,))
    return jsonify(p)


# ---------------------------------------------------------------- sales / POS
@app.post("/api/sales")
def sale_create():
    d = request.get_json(silent=True) or {}
    items = d.get("items") or []
    if not items:
        raise ApiError("Cart is empty")
    mode = str(d.get("payment_mode") or "cash").lower()
    if mode not in ("cash", "upi", "card", "credit"):
        raise ApiError("Invalid payment mode")
    discount = r2(num(d.get("discount")))
    cust_id = d.get("customer_id") or None
    with Tx():
        cust = None
        if cust_id:
            cust = one("SELECT * FROM customers WHERE id=? AND active=1", (cust_id,))
            if not cust:
                raise ApiError("Customer not found")
        # merge duplicate lines, validate stock
        merged = {}
        for it in items:
            merged[int(it["product_id"])] = merged.get(int(it["product_id"]), 0) + num(it.get("qty"))
        lines, subtotal = [], 0.0
        for pid, qty in merged.items():
            p = one("SELECT * FROM products WHERE id=? AND active=1", (pid,))
            if not p:
                raise ApiError("A product in the cart no longer exists")
            if qty <= 0:
                raise ApiError("Quantity must be positive for %s" % p["name"])
            if qty > p["stock"] + 1e-9:
                raise ApiError("Not enough stock for %s (available %g %s)" % (p["name"], p["stock"], p["unit"]))
            lt = r2(qty * p["price"])
            subtotal += lt
            lines.append((p, qty, lt))
        subtotal = r2(subtotal)
        if discount < 0 or discount > subtotal + 0.005:
            raise ApiError("Discount must be between 0 and %.2f" % subtotal)
        ratio = (subtotal - discount) / subtotal if subtotal else 1
        total = r2(subtotal - discount)
        if mode == "credit":
            if not cust:
                raise ApiError("Select a customer for credit (udhaar) sales")
            paid = r2(num(d.get("paid")))
            if paid < 0 or paid > total + 0.005:
                raise ApiError("Paid amount must be between 0 and %.2f" % total)
        else:
            paid = total
        t_taxable = t_gst = 0.0
        prepared = []
        for p, qty, lt in lines:  # prices are GST-inclusive
            net = lt * ratio
            taxable = net / (1 + p["gst"] / 100)
            prepared.append((p, qty, lt, r2(taxable), r2(net - taxable)))
            t_taxable += taxable
            t_gst += net - taxable
        cur = db().execute("INSERT INTO sales(invoice_no,date,customer_id,subtotal,discount,taxable,gst,total,paid,payment_mode) VALUES('',?,?,?,?,?,?,?,?,?)",
                           (now(), cust["id"] if cust else None, subtotal, discount, r2(t_taxable), r2(t_gst), total, paid, mode))
        sid = cur.lastrowid
        inv = "INV-%06d" % sid
        db().execute("UPDATE sales SET invoice_no=? WHERE id=?", (inv, sid))
        for p, qty, lt, taxable, gst_amt in prepared:
            db().execute("INSERT INTO sale_items(sale_id,product_id,name,qty,price,gst,line_total,taxable,gst_amt,cost) VALUES(?,?,?,?,?,?,?,?,?,?)",
                         (sid, p["id"], p["name"], qty, p["price"], p["gst"], lt, taxable, gst_amt, p["cost"]))
            db().execute("UPDATE products SET stock=stock-? WHERE id=?", (qty, p["id"]))
            db().execute("INSERT INTO stock_log(product_id,change,reason,ref,date) VALUES(?,?,?,?,?)", (p["id"], -qty, "Sale", inv, now()))
        if cust and total - paid > 0.005:
            db().execute("UPDATE customers SET balance=ROUND(balance+?,2) WHERE id=?", (total - paid, cust["id"]))
    return jsonify(id=sid, invoice_no=inv, total=total), 201


@app.get("/api/sales")
def sale_list():
    sql = "SELECT s.*, c.name AS customer FROM sales s LEFT JOIN customers c ON c.id=s.customer_id WHERE 1=1"
    args = []
    if request.args.get("from"):
        sql += " AND date(s.date)>=?"
        args.append(request.args["from"])
    if request.args.get("to"):
        sql += " AND date(s.date)<=?"
        args.append(request.args["to"])
    if request.args.get("q"):
        sql += " AND (s.invoice_no LIKE ? OR c.name LIKE ?)"
        args += ["%" + request.args["q"] + "%"] * 2
    return jsonify(rows(sql + " ORDER BY s.id DESC LIMIT 500", args))


def load_sale(i):
    s = one("SELECT s.*, c.name AS customer, c.phone AS customer_phone FROM sales s LEFT JOIN customers c ON c.id=s.customer_id WHERE s.id=?", (i,))
    if not s:
        raise ApiError("Sale not found", 404)
    s["items"] = rows("SELECT * FROM sale_items WHERE sale_id=?", (i,))
    return s


@app.get("/api/sales/<int:i>")
def sale_get(i):
    return jsonify(load_sale(i))


@app.post("/api/sales/<int:i>/cancel")
def sale_cancel(i):
    with Tx():
        s = one("SELECT * FROM sales WHERE id=?", (i,))
        if not s:
            raise ApiError("Sale not found", 404)
        if s["status"] == "cancelled":
            raise ApiError("Already cancelled")
        for it in rows("SELECT * FROM sale_items WHERE sale_id=?", (i,)):
            db().execute("UPDATE products SET stock=stock+? WHERE id=?", (it["qty"], it["product_id"]))
            db().execute("INSERT INTO stock_log(product_id,change,reason,ref,date) VALUES(?,?,?,?,?)",
                         (it["product_id"], it["qty"], "Sale cancelled", s["invoice_no"], now()))
        due = r2(s["total"] - s["paid"])
        if s["customer_id"] and due > 0:
            db().execute("UPDATE customers SET balance=ROUND(balance-?,2) WHERE id=?", (due, s["customer_id"]))
        db().execute("UPDATE sales SET status='cancelled' WHERE id=?", (i,))
    return jsonify(ok=True)


INVOICE_HTML = """<!doctype html><html><head><meta charset="utf-8"><title>{{ s.invoice_no }}</title>
<style>
body{font-family:Arial,sans-serif;font-size:13px;max-width:380px;margin:12px auto;color:#111}
h2,h3,p{margin:2px 0;text-align:center} table{width:100%;border-collapse:collapse;margin-top:8px}
th,td{padding:3px 2px;border-bottom:1px dashed #999;text-align:right} th:first-child,td:first-child{text-align:left}
.tot td{border:none} .b{font-weight:bold} .c{text-align:center} .x{color:#c00;font-weight:bold;text-align:center;font-size:18px}
@media print{.np{display:none}}
</style></head><body>
<h2>{{ cfg.shop_name }}</h2><p>{{ cfg.shop_address }}</p>
{% if cfg.shop_phone %}<p>Ph: {{ cfg.shop_phone }}</p>{% endif %}{% if cfg.shop_gstin %}<p>GSTIN: {{ cfg.shop_gstin }}</p>{% endif %}
<h3>TAX INVOICE</h3>{% if s.status=='cancelled' %}<div class="x">CANCELLED</div>{% endif %}
<p class="c">{{ s.invoice_no }} &middot; {{ s.date }}</p>
{% if s.customer %}<p class="c">Customer: {{ s.customer }} {{ s.customer_phone or '' }}</p>{% endif %}
<table><tr><th>Item</th><th>Qty</th><th>Rate</th><th>GST%</th><th>Amount</th></tr>
{% for i in s['items'] %}<tr><td>{{ i.name }}</td><td>{{ '%g'|format(i.qty) }}</td><td>{{ '%.2f'|format(i.price) }}</td><td>{{ '%g'|format(i.gst) }}</td><td>{{ '%.2f'|format(i.line_total) }}</td></tr>{% endfor %}
</table><table class="tot">
<tr><td>Subtotal</td><td>{{ '%.2f'|format(s.subtotal) }}</td></tr>
{% if s.discount %}<tr><td>Discount</td><td>-{{ '%.2f'|format(s.discount) }}</td></tr>{% endif %}
<tr><td>Taxable value</td><td>{{ '%.2f'|format(s.taxable) }}</td></tr>
<tr><td>CGST</td><td>{{ '%.2f'|format(s.gst/2) }}</td></tr><tr><td>SGST</td><td>{{ '%.2f'|format(s.gst/2) }}</td></tr>
<tr class="b"><td>TOTAL</td><td>{{ '%.2f'|format(s.total) }}</td></tr>
<tr><td>Paid ({{ s.payment_mode|upper }})</td><td>{{ '%.2f'|format(s.paid) }}</td></tr>
{% if s.total-s.paid>0.005 %}<tr class="b"><td>Balance due</td><td>{{ '%.2f'|format(s.total-s.paid) }}</td></tr>{% endif %}
</table><p style="margin-top:10px">{{ cfg.invoice_footer }}</p>
<p class="np"><br><button onclick="window.print()">Print</button></p>
<script>if(location.search.indexOf('print=1')>-1)window.print()</script></body></html>"""


@app.get("/invoice/<int:i>")
def invoice(i):
    try:
        s = load_sale(i)
    except ApiError:
        abort(404)
    cfg = {r["key"]: r["value"] for r in rows("SELECT * FROM settings")}
    return render_template_string(INVOICE_HTML, s=s, cfg=cfg)


# ---------------------------------------------------------------- dashboard
@app.get("/api/dashboard")
def dashboard():
    t = today()
    month = t[:7]
    sold = "status='completed'"
    d = {
        "today_sales": one("SELECT COALESCE(SUM(total),0) v, COUNT(*) n FROM sales WHERE %s AND date(date)=?" % sold, (t,)),
        "month_sales": one("SELECT COALESCE(SUM(total),0) v, COUNT(*) n FROM sales WHERE %s AND substr(date,1,7)=?" % sold, (month,)),
        "month_profit": one("""SELECT COALESCE(SUM(i.taxable - i.qty*i.cost),0) v FROM sale_items i JOIN sales s ON s.id=i.sale_id
                               WHERE s.status='completed' AND substr(s.date,1,7)=?""", (month,))["v"],
        "stock_value": one("SELECT COALESCE(SUM(stock*cost),0) v FROM products WHERE active=1")["v"],
        "low_stock": rows("SELECT id,name,stock,reorder,unit FROM products WHERE active=1 AND stock<=reorder ORDER BY stock-reorder LIMIT 10"),
        "low_stock_count": one("SELECT COUNT(*) n FROM products WHERE active=1 AND stock<=reorder")["n"],
        "expiring": rows("SELECT id,name,expiry,stock FROM products WHERE active=1 AND expiry<>'' AND stock>0 AND expiry<=? ORDER BY expiry LIMIT 10",
                         ((datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d"),)),
        "customer_dues": one("SELECT COALESCE(SUM(balance),0) v FROM customers WHERE active=1")["v"],
        "supplier_dues": one("SELECT COALESCE(SUM(balance),0) v FROM suppliers WHERE active=1")["v"],
        "top_products": rows("""SELECT i.name, ROUND(SUM(i.qty),2) qty, ROUND(SUM(i.line_total),2) amount FROM sale_items i JOIN sales s ON s.id=i.sale_id
                                WHERE s.status='completed' AND substr(s.date,1,7)=? GROUP BY i.product_id ORDER BY amount DESC LIMIT 5""", (month,)),
    }
    days = [(datetime.now() - timedelta(days=n)).strftime("%Y-%m-%d") for n in range(6, -1, -1)]
    by = {r["d"]: r["v"] for r in rows("SELECT date(date) d, SUM(total) v FROM sales WHERE status='completed' AND date(date)>=? GROUP BY d", (days[0],))}
    d["last7"] = [{"date": x, "total": round(by.get(x, 0), 2)} for x in days]
    return jsonify(d)


# ---------------------------------------------------------------- reports
@app.get("/api/reports/<kind>")
def report(kind):
    fr = request.args.get("from") or "1970-01-01"
    to = request.args.get("to") or "2999-12-31"
    ok = "s.status='completed' AND date(s.date)>=? AND date(s.date)<=?"
    if kind == "sales_daily":
        cols = ["Date", "Invoices", "Taxable", "GST", "Discount", "Total"]
        data = rows("""SELECT date(s.date) d, COUNT(*) n, ROUND(SUM(taxable),2) t, ROUND(SUM(gst),2) g, ROUND(SUM(discount),2) di, ROUND(SUM(total),2) tt
                       FROM sales s WHERE %s GROUP BY d ORDER BY d DESC""" % ok, (fr, to))
        out = [[r["d"], r["n"], r["t"], r["g"], r["di"], r["tt"]] for r in data]
    elif kind == "sales_product":
        cols = ["Product", "Qty sold", "Revenue", "Profit (ex-GST)"]
        data = rows("""SELECT i.name, ROUND(SUM(i.qty),2) q, ROUND(SUM(i.line_total),2) a, ROUND(SUM(i.taxable-i.qty*i.cost),2) p
                       FROM sale_items i JOIN sales s ON s.id=i.sale_id WHERE %s GROUP BY i.product_id ORDER BY a DESC""" % ok, (fr, to))
        out = [[r["name"], r["q"], r["a"], r["p"]] for r in data]
    elif kind == "gst":
        cols = ["GST %", "Taxable value", "CGST", "SGST", "Total GST"]
        data = rows("""SELECT i.gst g, ROUND(SUM(i.taxable),2) t, ROUND(SUM(i.gst_amt),2) a
                       FROM sale_items i JOIN sales s ON s.id=i.sale_id WHERE %s GROUP BY i.gst ORDER BY i.gst""" % ok, (fr, to))
        out = [[r["g"], r["t"], round(r["a"] / 2, 2), round(r["a"] / 2, 2), r["a"]] for r in data]
    elif kind == "stock_valuation":
        cols = ["Product", "Category", "Stock", "Unit", "Cost", "Value"]
        data = rows("SELECT name,category,stock,unit,cost,ROUND(stock*cost,2) v FROM products WHERE active=1 ORDER BY v DESC")
        out = [[r["name"], r["category"], r["stock"], r["unit"], r["cost"], r["v"]] for r in data]
    elif kind == "low_stock":
        cols = ["Product", "Stock", "Reorder level", "Unit"]
        data = rows("SELECT name,stock,reorder,unit FROM products WHERE active=1 AND stock<=reorder ORDER BY stock")
        out = [[r["name"], r["stock"], r["reorder"], r["unit"]] for r in data]
    elif kind == "expiry":
        cols = ["Product", "Expiry", "Stock"]
        data = rows("SELECT name,expiry,stock FROM products WHERE active=1 AND expiry<>'' ORDER BY expiry")
        out = [[r["name"], r["expiry"], r["stock"]] for r in data]
    elif kind == "customer_dues":
        cols = ["Customer", "Phone", "Outstanding"]
        data = rows("SELECT name,phone,balance FROM customers WHERE active=1 AND balance>0 ORDER BY balance DESC")
        out = [[r["name"], r["phone"], r["balance"]] for r in data]
    elif kind == "supplier_dues":
        cols = ["Supplier", "Phone", "Payable"]
        data = rows("SELECT name,phone,balance FROM suppliers WHERE active=1 AND balance>0 ORDER BY balance DESC")
        out = [[r["name"], r["phone"], r["balance"]] for r in data]
    else:
        raise ApiError("Unknown report", 404)
    return jsonify(columns=cols, rows=out)


init_db()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    print("Grocery ERP running at http://localhost:%d  (login: admin / admin123)" % port)
    app.run(host="0.0.0.0", port=port, debug=False)
