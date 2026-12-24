// The live site has no server, so this file answers the same /api requests as app.py,
// using the FixTrack schema running in SQLite inside the browser.
const FixLocal = (() => {
  const STATUSES = ["Received", "Diagnosing", "Waiting for Parts", "Repairing", "Ready", "Delivered"];
  const TABLES = ["customers", "device_types", "devices", "technicians", "technician_specialties", "repair_tickets", "ticket_status_history", "suppliers", "parts", "supplier_prices", "ticket_parts", "reorder_suggestions", "warranties", "payments"];
  const KEY = "fixtrack-db-4", DAY = 864e5;
  let SQL, db;

  const all = (sql, p = []) => { const s = db.prepare(sql), out = []; try { s.bind(p); while (s.step()) out.push(s.getAsObject()); } finally { s.free(); } return out; };
  const one = (sql, p) => all(sql, p)[0] || null;
  const run = (sql, p = []) => db.run(sql, p);
  const lastId = () => one("SELECT last_insert_rowid() AS id").id;
  const fail = (m) => { throw new Error(m); };

  function save() {
    try {
      const bytes = db.export(); db.exec("PRAGMA foreign_keys = ON");
      let s = ""; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
      localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), db: btoa(s) }));
    } catch (_) { /* private window: the data lives until the tab closes */ }
  }

  // same rule as the MySQL procedure: right specialty, fewest open tickets
  function assign(id) {
    const type = one("SELECT d.type_id FROM repair_tickets t JOIN devices d ON d.device_id = t.device_id WHERE t.ticket_id = ?", [id]);
    if (!type) return;
    const tech = one(`SELECT ts.tech_id FROM technician_specialties ts
      LEFT JOIN repair_tickets t ON t.tech_id = ts.tech_id AND t.status NOT IN ('Ready','Delivered')
      WHERE ts.type_id = ? GROUP BY ts.tech_id ORDER BY COUNT(t.ticket_id) LIMIT 1`, [type.type_id]);
    run("UPDATE repair_tickets SET tech_id = ? WHERE ticket_id = ?", [tech ? tech.tech_id : null, id]);
  }

  // the sample year ends on 24 December 2026; slide it forward so the shop always looks like today
  function bringToToday() {
    const days = Math.max(0, Math.floor((Date.now() - new Date("2026-12-24T00:00:00")) / DAY)); if (!days) return;
    const by = `+${days} days`;
    for (const [t, cols, f] of [["customers", ["created_at"], "datetime"], ["repair_tickets", ["created_at", "completed_at"], "datetime"], ["ticket_status_history", ["changed_at"], "datetime"], ["payments", ["paid_at"], "datetime"], ["reorder_suggestions", ["created_at"], "datetime"], ["warranties", ["start_date", "end_date"], "date"], ["supplier_prices", ["price_date"], "date"]])
      run(`UPDATE ${t} SET ${cols.map((c) => `${c} = ${f}(${c}, '${by}')`).join(", ")}`);
  }

  async function fresh() {
    const [schema, seed] = await Promise.all(["schema.sql", "seed.sql"].map((u) => fetch(u).then((r) => r.text())));
    const [tables, triggers] = schema.split("-- triggers\n");
    db = new SQL.Database(); db.exec(tables); db.exec("BEGIN;" + seed + "COMMIT;"); bringToToday(); db.exec(triggers); db.exec("PRAGMA foreign_keys = ON");
    save();
  }
  async function start() {
    SQL = await initSqlJs({ locateFile: (f) => "vendor/" + f });
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && Date.now() - s.at < 3 * DAY) { db = new SQL.Database(Uint8Array.from(atob(s.db), (c) => c.charCodeAt(0))); db.exec("PRAGMA foreign_keys = ON"); one("SELECT COUNT(*) FROM repair_tickets"); return; }
    } catch (_) { /* fall through to a new database */ }
    await fresh();
  }

  const ticket = (id) => {
    const t = one("SELECT o.*, c.phone FROM v_ticket_overview o JOIN repair_tickets t USING (ticket_id) JOIN devices d USING (device_id) JOIN customers c USING (customer_id) WHERE o.ticket_id = ?", [id]) || fail("Ticket not found");
    t.history = all("SELECT status, changed_at FROM ticket_status_history WHERE ticket_id = ? ORDER BY changed_at, history_id", [id]);
    t.parts = all("SELECT p.name AS part, s.name AS supplier, tp.qty_used FROM ticket_parts tp JOIN parts p USING (part_id) JOIN suppliers s USING (supplier_id) WHERE tp.ticket_id = ?", [id]);
    t.payments = all("SELECT amount, method, paid_at FROM payments WHERE ticket_id = ? ORDER BY paid_at", [id]);
    t.warranty = one("SELECT start_date, end_date FROM warranties WHERE ticket_id = ?", [id]);
    t.return_of = one("SELECT original_ticket, original_issue, warranty_end FROM v_repeat_faults WHERE new_ticket = ?", [id]);
    return t;
  };
  const reorders = () => all(`SELECT r.suggestion_id, p.name AS part, s.name AS supplier, r.suggested_qty, r.unit_price, r.suggested_qty * r.unit_price AS total, r.status, r.created_at
    FROM reorder_suggestions r JOIN parts p USING (part_id) JOIN suppliers s USING (supplier_id)
    ORDER BY CASE r.status WHEN 'Pending' THEN 1 WHEN 'Ordered' THEN 2 WHEN 'Received' THEN 3 ELSE 4 END, r.created_at DESC`);

  const GET = {
    summary: () => ({
      open_tickets: one("SELECT COUNT(*) n FROM repair_tickets WHERE status NOT IN ('Ready','Delivered')").n,
      ready: one("SELECT COUNT(*) n FROM repair_tickets WHERE status = 'Ready'").n,
      low_stock: one("SELECT COUNT(*) n FROM v_low_stock").n,
      pending_reorders: one("SELECT COUNT(*) n FROM reorder_suggestions WHERE status IN ('Pending','Ordered')").n,
      warranty_returns: one("SELECT COUNT(*) n FROM v_repeat_faults").n,
      revenue: one("SELECT COALESCE(SUM(amount), 0) n FROM payments").n,
      billed: one("SELECT COALESCE(SUM(cost), 0) n FROM repair_tickets WHERE status IN ('Ready','Delivered')").n }),
    ledger: () => ({
      history: all("SELECT history_id, ticket_id, status FROM ticket_status_history ORDER BY history_id DESC LIMIT 12"),
      warranties: all("SELECT warranty_id, ticket_id, end_date FROM warranties ORDER BY warranty_id DESC LIMIT 6"),
      reorders: all("SELECT r.suggestion_id, p.name AS part, s.name AS supplier, r.suggested_qty FROM reorder_suggestions r JOIN parts p USING (part_id) JOIN suppliers s USING (supplier_id) ORDER BY r.suggestion_id DESC LIMIT 6"),
      parts: all("SELECT part_id, name, stock_qty FROM parts"),
      payments: all("SELECT payment_id, ticket_id, amount, method FROM payments ORDER BY payment_id DESC LIMIT 6"),
      completed: all("SELECT ticket_id FROM repair_tickets WHERE completed_at IS NOT NULL"),
      tech: all("SELECT t.ticket_id, te.name FROM repair_tickets t LEFT JOIN technicians te USING (tech_id)") }),
    tables: () => Object.fromEntries(TABLES.map((n) => [n, one(`SELECT COUNT(*) n FROM ${n}`).n])),
    lookups: () => ({
      statuses: STATUSES,
      device_types: all("SELECT type_id, name FROM device_types ORDER BY name"),
      customers: all("SELECT customer_id, name, phone FROM customers ORDER BY name"),
      technicians: all("SELECT tech_id, name FROM technicians ORDER BY name"),
      suppliers: all("SELECT supplier_id, name FROM suppliers ORDER BY name"),
      parts: all("SELECT p.part_id, p.name, p.stock_qty, dt.name AS device_type FROM parts p JOIN device_types dt ON dt.type_id = p.compatible_type_id ORDER BY p.name") }),
    tickets: () => { const back = new Set(all("SELECT new_ticket FROM v_repeat_faults").map((r) => r.new_ticket)); return all("SELECT * FROM v_ticket_overview ORDER BY ticket_id DESC").map((r) => ({ ...r, warranty_return: back.has(r.ticket_id) })); },
    parts: () => { const best = Object.fromEntries(all("SELECT part_id, supplier_id, supplier, price FROM v_supplier_price_comparison WHERE price_rank = 1").map((r) => [r.part_id, r]));
      return all("SELECT p.part_id, p.name, dt.name AS device_type, p.stock_qty, p.min_stock, p.reorder_qty, p.stock_qty <= p.min_stock AS low FROM parts p JOIN device_types dt ON dt.type_id = p.compatible_type_id ORDER BY p.part_id")
        .map((r) => ({ ...r, low: !!r.low, best_supplier: best[r.part_id]?.supplier ?? null, best_supplier_id: best[r.part_id]?.supplier_id ?? null, best_price: best[r.part_id]?.price ?? null })); },
    prices: () => all("SELECT * FROM v_supplier_price_comparison ORDER BY part_name, price_rank"),
    reorders,
    insights: () => ({
      parts: all("SELECT * FROM v_part_return_stats"), suppliers: all("SELECT * FROM v_supplier_return_stats"),
      technicians: all("SELECT * FROM v_tech_return_stats"), models: all("SELECT * FROM v_model_fault_stats"),
      repeat_faults: all("SELECT * FROM v_repeat_faults ORDER BY new_ticket DESC") }),
    customers: () => all(`SELECT c.customer_id, c.name, c.phone, c.email, COUNT(DISTINCT d.device_id) AS devices, COUNT(DISTINCT t.ticket_id) AS repairs,
      (SELECT COALESCE(SUM(p.amount), 0) FROM payments p JOIN repair_tickets t2 USING (ticket_id) JOIN devices d2 USING (device_id) WHERE d2.customer_id = c.customer_id) AS spent, MAX(t.created_at) AS last_visit
      FROM customers c LEFT JOIN devices d USING (customer_id) LEFT JOIN repair_tickets t USING (device_id) GROUP BY c.customer_id ORDER BY last_visit DESC`),
    technicians: () => { const back = Object.fromEntries(all("SELECT * FROM v_tech_return_stats").map((r) => [r.tech_id, r.returns_count]));
      return all(`SELECT te.tech_id, te.name, te.phone, (SELECT GROUP_CONCAT(dt.name, ', ') FROM technician_specialties ts JOIN device_types dt USING (type_id) WHERE ts.tech_id = te.tech_id) AS specialties,
        COUNT(t.ticket_id) AS total_jobs, COALESCE(SUM(t.status NOT IN ('Ready','Delivered')), 0) AS open_jobs, COALESCE(SUM(t.status IN ('Ready','Delivered')), 0) AS finished
        FROM technicians te LEFT JOIN repair_tickets t USING (tech_id) GROUP BY te.tech_id ORDER BY te.tech_id`).map((r) => ({ ...r, returns: back[r.tech_id] || 0 })); },
    suppliers: () => { const back = Object.fromEntries(all("SELECT * FROM v_supplier_return_stats").map((r) => [r.supplier_id, r.returns_count]));
      return all(`SELECT s.supplier_id, s.name, s.phone,
        (SELECT COUNT(*) FROM v_supplier_price_comparison pc WHERE pc.supplier_id = s.supplier_id) AS parts_offered,
        (SELECT COUNT(*) FROM v_supplier_price_comparison pc WHERE pc.supplier_id = s.supplier_id AND pc.price_rank = 1) AS cheapest_for,
        (SELECT COALESCE(SUM(tp.qty_used), 0) FROM ticket_parts tp WHERE tp.supplier_id = s.supplier_id) AS parts_installed FROM suppliers s ORDER BY s.name`)
        .map((r) => ({ ...r, returns: back[r.supplier_id] || 0, return_rate: r.parts_installed ? Math.round((back[r.supplier_id] || 0) / r.parts_installed * 100) : 0 })); },
  };

  function createTicket(b) {
    if (!b.issue) fail("Describe the issue");
    run("BEGIN");
    try {
      let c = b.customer_id, d = b.device_id;
      if (!c) { if (!b.customer?.name || !b.customer?.phone) fail("Enter the customer's name and phone"); run("INSERT INTO customers (name, phone, email) VALUES (?, ?, ?)", [b.customer.name, b.customer.phone, b.customer.email || null]); c = lastId(); }
      if (!d) { if (!b.device?.brand || !b.device?.model) fail("Enter the device's brand and model"); run("INSERT INTO devices (customer_id, type_id, brand, model, serial_no) VALUES (?, ?, ?, ?, ?)", [c, b.device.type_id, b.device.brand, b.device.model, b.device.serial_no || null]); d = lastId(); }
      run("INSERT INTO repair_tickets (device_id, issue, cost) VALUES (?, ?, ?)", [d, b.issue, b.cost || 0]);
      const id = one("SELECT MAX(ticket_id) id FROM repair_tickets").id;
      assign(id); run("COMMIT"); return ticket(id);
    } catch (e) { run("ROLLBACK"); throw e; }
  }

  function handle(path, body) {
    const [p, q] = path.replace(/^\/?api\//, "").split("?"), s = p.split("/"), id = Number(s[1]);
    if (body === undefined) {
      if (s[0] === "peek") { if (!TABLES.includes(s[1])) fail("Unknown table"); const r = db.exec(`SELECT * FROM ${s[1]} ORDER BY rowid DESC LIMIT 12`)[0] || { columns: [], values: [] }; return { columns: r.columns, rows: r.values, total: one(`SELECT COUNT(*) n FROM ${s[1]}`).n }; }
      if (s[0] === "tickets" && id) return ticket(id);
      if (s[0] === "customers" && id) {
        const c = one("SELECT customer_id, name, phone, email FROM customers WHERE customer_id = ?", [id]) || fail("Customer not found");
        c.devices = all("SELECT d.device_id, d.brand, d.model, d.serial_no, dt.name AS device_type FROM devices d JOIN device_types dt USING (type_id) WHERE d.customer_id = ?", [id]);
        if (s[2] === "devices") return c.devices;
        c.tickets = all("SELECT o.ticket_id, o.device, o.device_type, o.issue, o.status, o.cost, o.created_at FROM v_ticket_overview o JOIN repair_tickets t USING (ticket_id) JOIN devices d USING (device_id) WHERE d.customer_id = ? ORDER BY o.ticket_id DESC", [id]);
        return c;
      }
      if (s[0] === "track") {
        const u = new URLSearchParams(q), t = one("SELECT t.ticket_id FROM repair_tickets t JOIN devices d USING (device_id) JOIN customers c USING (customer_id) WHERE t.ticket_id = ? AND c.phone = ?", [Number(u.get("ticket")), (u.get("phone") || "").trim()]);
        return t ? { ...ticket(t.ticket_id), steps: STATUSES } : fail("No repair found with that ticket number and phone number");
      }
      return (GET[s[0]] || (() => fail("Unknown address")))();
    }
    let out;
    if (s[0] === "tickets" && !s[1]) out = createTicket(body);
    else if (s[0] === "tickets") {
      if (s[2] === "status") { if (!STATUSES.includes(body.status)) fail("Unknown status"); run("UPDATE repair_tickets SET status = ? WHERE ticket_id = ?", [body.status, id]); }
      if (s[2] === "assign") assign(id);
      if (s[2] === "parts") { try { run("INSERT INTO ticket_parts (ticket_id, part_id, supplier_id, qty_used) VALUES (?, ?, ?, ?)", [id, body.part_id, body.supplier_id, body.qty || 1]); } catch (e) { fail(/UNIQUE/.test(e.message) ? "This part is already on the ticket" : e.message); } }
      if (s[2] === "payments") { if (!(Number(body.amount) > 0)) fail("Enter an amount"); run("INSERT INTO payments (ticket_id, amount, method) VALUES (?, ?, ?)", [id, Number(body.amount), body.method || "Cash"]); }
      out = ticket(id);
    } else if (s[0] === "reorders") {
      if (s[2] === "order") run("UPDATE reorder_suggestions SET status = 'Ordered' WHERE suggestion_id = ? AND status = 'Pending'", [id]);
      if (s[2] === "cancel") run("UPDATE reorder_suggestions SET status = 'Cancelled' WHERE suggestion_id = ? AND status IN ('Pending','Ordered')", [id]);
      if (s[2] === "receive") { const r = one("SELECT part_id, suggested_qty FROM reorder_suggestions WHERE suggestion_id = ? AND status IN ('Pending','Ordered')", [id]);
        if (r) { run("UPDATE parts SET stock_qty = stock_qty + ? WHERE part_id = ?", [r.suggested_qty, r.part_id]); run("UPDATE reorder_suggestions SET status = 'Received' WHERE suggestion_id = ?", [id]); } }
      out = reorders();
    }
    save(); return out;
  }

  // the SQL page: anything goes, it is the visitor's own copy
  function sql(text) {
    const t0 = performance.now(), res = db.exec(text), ms = performance.now() - t0;
    db.exec("PRAGMA foreign_keys = ON"); save();
    const last = res[res.length - 1];
    return { ms, columns: last ? last.columns : [], rows: last ? last.values : [], changed: db.getRowsModified() };
  }
  return { start, handle, sql, reset: fresh };
})();
