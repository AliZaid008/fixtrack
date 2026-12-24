"""
FixTrack web app: a REST API on top of the fixtrack MySQL database.

The pages are in docs/ (the same files as the live site). Most of the logic lives in
the database itself: triggers, procedures and views. This file mostly passes requests
to it and returns JSON.

Run:  python app.py   then open http://localhost:5000
"""
import pymysql
from flask import Flask, Response, jsonify, request, send_from_directory

import db

app = Flask(__name__, static_folder=None)

STATUSES = ["Received", "Diagnosing", "Waiting for Parts", "Repairing", "Ready", "Delivered"]
OPEN_STATUSES = STATUSES[:5]


def error(message, code=400):
    return jsonify(error=message), code


@app.errorhandler(pymysql.MySQLError)
def mysql_error(e):
    # errors raised by our triggers (SIGNAL '45000') come here,
    # e.g. "Not enough stock for this part"
    message = e.args[1] if len(e.args) > 1 else str(e)
    return error(message)


# ------------------------------------------------------------------ pages

@app.get("/")
def home():
    return send_from_directory("docs", "index.html")


@app.get("/config.js")
def config_js():
    # tells the pages to use this API instead of the copy that runs in the browser
    return Response("window.FIXTRACK_SERVER = true;", mimetype="text/javascript")


@app.get("/<path:name>")
def page(name):
    return send_from_directory("docs", name)


# ------------------------------------------------------------------ summary + lookups

@app.get("/api/summary")
def summary():
    return jsonify(
        open_tickets=db.query_one(
            "SELECT COUNT(*) AS n FROM repair_tickets WHERE status NOT IN ('Ready','Delivered')")["n"],
        ready=db.query_one("SELECT COUNT(*) AS n FROM repair_tickets WHERE status = 'Ready'")["n"],
        low_stock=db.query_one("SELECT COUNT(*) AS n FROM v_low_stock")["n"],
        pending_reorders=db.query_one(
            "SELECT COUNT(*) AS n FROM reorder_suggestions WHERE status IN ('Pending','Ordered')")["n"],
        warranty_returns=db.query_one("SELECT COUNT(*) AS n FROM v_repeat_faults")["n"],
        revenue=db.query_one("SELECT COALESCE(SUM(amount), 0) AS n FROM payments")["n"],
        billed=db.query_one("SELECT COALESCE(SUM(cost), 0) AS n FROM repair_tickets "
                            "WHERE status IN ('Ready','Delivered')")["n"],
    )


@app.get("/api/ledger")
def ledger():
    # the newest rows of each table; the page compares them before and after a change
    return jsonify(
        history=db.query("SELECT history_id, ticket_id, status FROM ticket_status_history "
                         "ORDER BY history_id DESC LIMIT 12"),
        warranties=db.query("SELECT warranty_id, ticket_id, end_date FROM warranties ORDER BY warranty_id DESC LIMIT 6"),
        reorders=db.query("""SELECT r.suggestion_id, p.name AS part, s.name AS supplier, r.suggested_qty
                               FROM reorder_suggestions r JOIN parts p USING (part_id) JOIN suppliers s USING (supplier_id)
                              ORDER BY r.suggestion_id DESC LIMIT 6"""),
        parts=db.query("SELECT part_id, name, stock_qty FROM parts"),
        payments=db.query("SELECT payment_id, ticket_id, amount, method FROM payments ORDER BY payment_id DESC LIMIT 6"),
        completed=db.query("SELECT ticket_id FROM repair_tickets WHERE completed_at IS NOT NULL"),
        tech=db.query("SELECT t.ticket_id, te.name FROM repair_tickets t LEFT JOIN technicians te USING (tech_id)"),
    )


TABLES = ["customers", "device_types", "devices", "technicians", "technician_specialties", "repair_tickets",
          "ticket_status_history", "suppliers", "parts", "supplier_prices", "ticket_parts",
          "reorder_suggestions", "warranties", "payments"]


@app.get("/api/tables")
def table_counts():
    return jsonify({t: db.query_one(f"SELECT COUNT(*) AS n FROM {t}")["n"] for t in TABLES})


@app.get("/api/peek/<table>")
def peek(table):
    # the newest rows of one table, for the back of its plate on the Database page
    if table not in TABLES:      # names cannot be passed as parameters, so only known ones are allowed
        return error("Unknown table", 404)
    rows = db.query(f"SELECT * FROM {table} ORDER BY 1 DESC LIMIT 12")
    total = db.query_one(f"SELECT COUNT(*) AS n FROM {table}")["n"]
    columns = [c["COLUMN_NAME"] for c in db.query(
        "SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = %s "
        "ORDER BY ordinal_position", (table,))]
    return jsonify(columns=columns, rows=[[r[c] for c in columns] for r in rows], total=total)


@app.get("/api/lookups")
def lookups():
    # everything the forms need for their dropdowns
    return jsonify(
        statuses=STATUSES,
        device_types=db.query("SELECT type_id, name FROM device_types ORDER BY name"),
        customers=db.query("SELECT customer_id, name, phone FROM customers ORDER BY name"),
        technicians=db.query("SELECT tech_id, name FROM technicians ORDER BY name"),
        suppliers=db.query("SELECT supplier_id, name FROM suppliers ORDER BY name"),
        parts=db.query("""SELECT p.part_id, p.name, p.stock_qty, dt.name AS device_type
                            FROM parts p JOIN device_types dt ON dt.type_id = p.compatible_type_id
                           ORDER BY p.name"""),
    )


@app.get("/api/customers/<int:customer_id>/devices")
def customer_devices(customer_id):
    return jsonify(db.query(
        """SELECT d.device_id, d.brand, d.model, d.serial_no, dt.name AS device_type
             FROM devices d JOIN device_types dt ON dt.type_id = d.type_id
            WHERE d.customer_id = %s""", (customer_id,)))


# ------------------------------------------------------------------ tickets

@app.get("/api/tickets")
def tickets():
    status = request.args.get("status")
    if status == "open":
        rows = db.query("SELECT * FROM v_ticket_overview WHERE status NOT IN ('Ready','Delivered') "
                        "ORDER BY ticket_id DESC")
    elif status in STATUSES:
        rows = db.query("SELECT * FROM v_ticket_overview WHERE status = %s ORDER BY ticket_id DESC", (status,))
    else:
        rows = db.query("SELECT * FROM v_ticket_overview ORDER BY ticket_id DESC")

    # mark tickets that are warranty returns so the table can flag them
    returns = {r["new_ticket"] for r in db.query("SELECT new_ticket FROM v_repeat_faults")}
    for r in rows:
        r["warranty_return"] = r["ticket_id"] in returns
    return jsonify(rows)


@app.get("/api/tickets/<int:ticket_id>")
def ticket_detail(ticket_id):
    ticket = db.query_one("SELECT * FROM v_ticket_overview WHERE ticket_id = %s", (ticket_id,))
    if not ticket:
        return error("Ticket not found", 404)
    ticket["phone"] = db.query_one(
        """SELECT c.phone FROM repair_tickets t JOIN devices d ON d.device_id = t.device_id
             JOIN customers c ON c.customer_id = d.customer_id WHERE t.ticket_id = %s""", (ticket_id,))["phone"]
    ticket["history"] = db.call("track_ticket", (ticket_id,))
    ticket["parts"] = db.query(
        """SELECT p.name AS part, s.name AS supplier, tp.qty_used
             FROM ticket_parts tp
             JOIN parts p     ON p.part_id = tp.part_id
             JOIN suppliers s ON s.supplier_id = tp.supplier_id
            WHERE tp.ticket_id = %s""", (ticket_id,))
    ticket["payments"] = db.query(
        "SELECT amount, method, paid_at FROM payments WHERE ticket_id = %s ORDER BY paid_at", (ticket_id,))
    ticket["warranty"] = db.query_one(
        "SELECT start_date, end_date FROM warranties WHERE ticket_id = %s", (ticket_id,))
    ticket["return_of"] = db.query_one(
        "SELECT original_ticket, original_issue, warranty_end FROM v_repeat_faults WHERE new_ticket = %s",
        (ticket_id,))
    return jsonify(ticket)


@app.post("/api/tickets")
def create_ticket():
    """
    Body: { customer_id or customer:{name,phone,email},
            device_id   or device:{type_id,brand,model,serial_no},
            issue, cost }
    Customer, device and ticket are saved in one transaction, so a failed
    step doesn't leave half the data behind.
    """
    body = request.get_json()
    if not body.get("issue"):
        return error("Describe the issue")

    conn = db.connect()
    try:
        conn.begin()
        with conn.cursor() as cur:
            customer_id = body.get("customer_id")
            if not customer_id:
                c = body["customer"]
                cur.execute("INSERT INTO customers (name, phone, email) VALUES (%s, %s, %s)",
                            (c["name"], c["phone"], c.get("email") or None))
                customer_id = cur.lastrowid

            device_id = body.get("device_id")
            if not device_id:
                d = body["device"]
                cur.execute("""INSERT INTO devices (customer_id, type_id, brand, model, serial_no)
                               VALUES (%s, %s, %s, %s, %s)""",
                            (customer_id, d["type_id"], d["brand"], d["model"], d.get("serial_no") or None))
                device_id = cur.lastrowid

            cur.execute("INSERT INTO repair_tickets (device_id, issue, cost) VALUES (%s, %s, %s)",
                        (device_id, body["issue"], body.get("cost") or 0))
            ticket_id = cur.lastrowid

            # the procedure picks the technician with the right specialty and fewest open jobs
            cur.callproc("assign_technician", (ticket_id,))
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    return jsonify(ticket_detail(ticket_id).get_json()), 201


@app.post("/api/tickets/<int:ticket_id>/status")
def update_status(ticket_id):
    status = request.get_json().get("status")
    if status not in STATUSES:
        return error("Unknown status")
    # the triggers do the rest: history row, completed_at, warranty on Delivered
    db.execute("UPDATE repair_tickets SET status = %s WHERE ticket_id = %s", (status, ticket_id))
    return ticket_detail(ticket_id)


@app.post("/api/tickets/<int:ticket_id>/assign")
def reassign(ticket_id):
    db.call("assign_technician", (ticket_id,))
    return ticket_detail(ticket_id)


@app.post("/api/tickets/<int:ticket_id>/parts")
def use_part(ticket_id):
    b = request.get_json()
    # stock check, stock update and auto-reorder all happen in triggers
    db.execute("INSERT INTO ticket_parts (ticket_id, part_id, supplier_id, qty_used) VALUES (%s, %s, %s, %s)",
               (ticket_id, b["part_id"], b["supplier_id"], b.get("qty") or 1))
    return ticket_detail(ticket_id)


@app.post("/api/tickets/<int:ticket_id>/payments")
def add_payment(ticket_id):
    b = request.get_json()
    if not b.get("amount") or float(b["amount"]) <= 0:
        return error("Enter an amount")
    db.execute("INSERT INTO payments (ticket_id, amount, method) VALUES (%s, %s, %s)",
               (ticket_id, b["amount"], b.get("method") or "Cash"))
    return ticket_detail(ticket_id)


# ------------------------------------------------------------------ inventory

@app.get("/api/parts")
def parts():
    rows = db.query(
        """SELECT p.part_id, p.name, dt.name AS device_type, p.stock_qty, p.min_stock, p.reorder_qty,
                  p.stock_qty <= p.min_stock AS low
             FROM parts p JOIN device_types dt ON dt.type_id = p.compatible_type_id
            ORDER BY low DESC, p.name""")
    # cheapest current supplier per part, from the comparison view
    best = {r["part_id"]: r for r in db.query(
        "SELECT part_id, supplier_id, supplier, price FROM v_supplier_price_comparison WHERE price_rank = 1")}
    for r in rows:
        r["low"] = bool(r["low"])
        b = best.get(r["part_id"])
        r["best_supplier"] = b["supplier"] if b else None
        r["best_supplier_id"] = b["supplier_id"] if b else None
        r["best_price"] = b["price"] if b else None
    return jsonify(rows)


@app.get("/api/prices")
def prices():
    return jsonify(db.query("SELECT * FROM v_supplier_price_comparison ORDER BY part_name, price_rank"))


@app.get("/api/reorders")
def reorders():
    return jsonify(db.query(
        """SELECT r.suggestion_id, p.name AS part, s.name AS supplier, r.suggested_qty,
                  r.unit_price, r.suggested_qty * r.unit_price AS total, r.status, r.created_at
             FROM reorder_suggestions r
             JOIN parts p     ON p.part_id = r.part_id
             JOIN suppliers s ON s.supplier_id = r.supplier_id
            ORDER BY FIELD(r.status, 'Pending', 'Ordered', 'Received', 'Cancelled'), r.created_at DESC"""))


@app.post("/api/reorders/<int:suggestion_id>/<action>")
def reorder_action(suggestion_id, action):
    if action == "order":
        db.execute("UPDATE reorder_suggestions SET status = 'Ordered' "
                   "WHERE suggestion_id = %s AND status = 'Pending'", (suggestion_id,))
    elif action == "receive":
        db.call("receive_reorder", (suggestion_id,))     # adds the stock back
    elif action == "cancel":
        db.execute("UPDATE reorder_suggestions SET status = 'Cancelled' "
                   "WHERE suggestion_id = %s AND status IN ('Pending','Ordered')", (suggestion_id,))
    else:
        return error("Unknown action")
    return reorders()


# ------------------------------------------------------------------ insights (big data angle)

@app.get("/api/insights")
def insights():
    return jsonify(
        parts=db.query("SELECT * FROM v_part_return_stats"),
        suppliers=db.query("SELECT * FROM v_supplier_return_stats"),
        technicians=db.query("SELECT * FROM v_tech_return_stats"),
        models=db.query("SELECT * FROM v_model_fault_stats"),
        repeat_faults=db.query("SELECT * FROM v_repeat_faults ORDER BY new_ticket DESC"),
        by_type=db.query(
            """SELECT dt.name AS device_type, COUNT(*) AS repairs
                 FROM repair_tickets t
                 JOIN devices d ON d.device_id = t.device_id
                 JOIN device_types dt ON dt.type_id = d.type_id
                GROUP BY dt.name ORDER BY repairs DESC"""),
    )


# ------------------------------------------------------------------ customers

@app.get("/api/customers")
def customers():
    return jsonify(db.query(
        """SELECT c.customer_id, c.name, c.phone, c.email, c.created_at,
                  COUNT(DISTINCT d.device_id) AS devices,
                  COUNT(DISTINCT t.ticket_id) AS repairs,
                  (SELECT COALESCE(SUM(p.amount), 0)
                     FROM payments p
                     JOIN repair_tickets t2 ON t2.ticket_id = p.ticket_id
                     JOIN devices d2        ON d2.device_id = t2.device_id
                    WHERE d2.customer_id = c.customer_id) AS spent,
                  MAX(t.created_at) AS last_visit
             FROM customers c
             LEFT JOIN devices d        ON d.customer_id = c.customer_id
             LEFT JOIN repair_tickets t ON t.device_id = d.device_id
            GROUP BY c.customer_id
            ORDER BY last_visit DESC"""))


@app.get("/api/customers/<int:customer_id>")
def customer_detail(customer_id):
    c = db.query_one("SELECT customer_id, name, phone, email, created_at FROM customers WHERE customer_id = %s",
                     (customer_id,))
    if not c:
        return error("Customer not found", 404)
    c["devices"] = customer_devices(customer_id).get_json()
    c["tickets"] = db.query(
        """SELECT t.ticket_id, CONCAT(d.brand, ' ', d.model) AS device, t.issue, t.status, t.cost, t.created_at
             FROM repair_tickets t JOIN devices d ON d.device_id = t.device_id
            WHERE d.customer_id = %s ORDER BY t.ticket_id DESC""", (customer_id,))
    return jsonify(c)


# ------------------------------------------------------------------ technicians

@app.get("/api/technicians")
def technicians():
    rows = db.query(
        """SELECT te.tech_id, te.name, te.phone,
                  (SELECT GROUP_CONCAT(dt.name ORDER BY dt.name SEPARATOR ', ')
                     FROM technician_specialties ts JOIN device_types dt ON dt.type_id = ts.type_id
                    WHERE ts.tech_id = te.tech_id) AS specialties,
                  COUNT(t.ticket_id) AS total_jobs,
                  SUM(t.status NOT IN ('Ready','Delivered')) AS open_jobs,
                  SUM(t.status IN ('Ready','Delivered')) AS finished,
                  COALESCE(SUM(t.cost), 0) AS work_value
             FROM technicians te
             LEFT JOIN repair_tickets t ON t.tech_id = te.tech_id
            GROUP BY te.tech_id
            ORDER BY te.name""")
    returns = {r["tech_id"]: r["returns_count"] for r in db.query("SELECT * FROM v_tech_return_stats")}
    for r in rows:
        r["returns"] = returns.get(r["tech_id"], 0)
        r["open_jobs"] = int(r["open_jobs"] or 0)
        r["finished"] = int(r["finished"] or 0)
    return jsonify(rows)


# ------------------------------------------------------------------ suppliers

@app.get("/api/suppliers")
def suppliers():
    rows = db.query(
        """SELECT s.supplier_id, s.name, s.phone,
                  (SELECT COUNT(*) FROM v_supplier_price_comparison pc
                    WHERE pc.supplier_id = s.supplier_id) AS parts_offered,
                  (SELECT COUNT(*) FROM v_supplier_price_comparison pc
                    WHERE pc.supplier_id = s.supplier_id AND pc.price_rank = 1) AS cheapest_for,
                  (SELECT COALESCE(SUM(tp.qty_used), 0) FROM ticket_parts tp
                    WHERE tp.supplier_id = s.supplier_id) AS parts_installed,
                  (SELECT COALESCE(SUM(r.suggested_qty * r.unit_price), 0) FROM reorder_suggestions r
                    WHERE r.supplier_id = s.supplier_id AND r.status IN ('Pending','Ordered')) AS open_orders
             FROM suppliers s
            ORDER BY s.name""")
    returns = {r["supplier_id"]: r["returns_count"] for r in db.query("SELECT * FROM v_supplier_return_stats")}
    for r in rows:
        r["returns"] = returns.get(r["supplier_id"], 0)
        # share of installed parts that came back under warranty
        r["return_rate"] = round(r["returns"] / r["parts_installed"] * 100) if r["parts_installed"] else 0
    return jsonify(rows)


# ------------------------------------------------------------------ public tracking

@app.get("/api/track")
def track():
    """
    Customers look up their ticket with the ticket number AND their phone number,
    so nobody can see someone else's repair by guessing ticket numbers.
    """
    ticket_id = request.args.get("ticket", type=int)
    phone = (request.args.get("phone") or "").strip()
    row = db.query_one(
        """SELECT t.ticket_id, t.issue, t.status, t.created_at, t.completed_at,
                  CONCAT(d.brand, ' ', d.model) AS device, te.name AS technician
             FROM repair_tickets t
             JOIN devices d   ON d.device_id = t.device_id
             JOIN customers c ON c.customer_id = d.customer_id
             LEFT JOIN technicians te ON te.tech_id = t.tech_id
            WHERE t.ticket_id = %s AND c.phone = %s""", (ticket_id, phone))
    if not row:
        return error("No repair found with that ticket number and phone number", 404)
    row["history"] = db.call("track_ticket", (ticket_id,))
    row["warranty"] = db.query_one("SELECT start_date, end_date FROM warranties WHERE ticket_id = %s",
                                   (ticket_id,))
    row["steps"] = STATUSES
    return jsonify(row)


if __name__ == "__main__":
    app.run(debug=True)
