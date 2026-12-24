-- The FixTrack schema in SQLite's dialect, used only by the live site.
-- The original MySQL version is database/fixtrack.sql.

-- tables

CREATE TABLE customers (
    customer_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name        VARCHAR(100) NOT NULL,
    phone       VARCHAR(20)  NOT NULL,
    email       VARCHAR(100),
    created_at  TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE device_types (
    type_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name    VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE devices (
    device_id   INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INT NOT NULL,
    type_id     INT NOT NULL,
    brand       VARCHAR(50) NOT NULL,
    model       VARCHAR(80) NOT NULL,
    serial_no   VARCHAR(80) UNIQUE,
    FOREIGN KEY (customer_id) REFERENCES customers(customer_id),
    FOREIGN KEY (type_id)     REFERENCES device_types(type_id)
);

CREATE TABLE technicians (
    tech_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name    VARCHAR(100) NOT NULL,
    phone   VARCHAR(20)
);

CREATE TABLE technician_specialties (
    tech_id INT NOT NULL,
    type_id INT NOT NULL,
    PRIMARY KEY (tech_id, type_id),
    FOREIGN KEY (tech_id) REFERENCES technicians(tech_id),
    FOREIGN KEY (type_id) REFERENCES device_types(type_id)
);

CREATE TABLE repair_tickets (
    ticket_id    INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id    INT NOT NULL,
    tech_id      INT NULL,
    issue        VARCHAR(255) NOT NULL,
    status       TEXT CHECK (status IN ('Received','Diagnosing','Waiting for Parts','Repairing','Ready','Delivered'))
                 NOT NULL DEFAULT 'Received',
    cost         DECIMAL(10,2) DEFAULT 0.00,
    created_at   TEXT DEFAULT (datetime('now','localtime')),
    completed_at TEXT NULL,
    FOREIGN KEY (device_id) REFERENCES devices(device_id),
    FOREIGN KEY (tech_id)   REFERENCES technicians(tech_id)
);

CREATE TABLE ticket_status_history (
    history_id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id  INT NOT NULL,
    status     VARCHAR(30) NOT NULL,
    changed_at TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (ticket_id) REFERENCES repair_tickets(ticket_id)
);

CREATE TABLE suppliers (
    supplier_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name        VARCHAR(100) NOT NULL,
    phone       VARCHAR(20)
);

CREATE TABLE parts (
    part_id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name               VARCHAR(100) NOT NULL,
    compatible_type_id INT NOT NULL,
    stock_qty          INT NOT NULL DEFAULT 0,
    min_stock          INT NOT NULL DEFAULT 5,
    reorder_qty        INT NOT NULL DEFAULT 20,
    FOREIGN KEY (compatible_type_id) REFERENCES device_types(type_id),
    CHECK (stock_qty >= 0)
);

CREATE TABLE supplier_prices (
    price_id    INTEGER PRIMARY KEY AUTOINCREMENT,
    part_id     INT NOT NULL,
    supplier_id INT NOT NULL,
    price       DECIMAL(10,2) NOT NULL,
    price_date  DATE NOT NULL,
    FOREIGN KEY (part_id)     REFERENCES parts(part_id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(supplier_id)
);

-- supplier_id = where the installed part came from, so we can see
-- which supplier's parts come back under warranty the most
CREATE TABLE ticket_parts (
    ticket_id   INT NOT NULL,
    part_id     INT NOT NULL,
    supplier_id INT NOT NULL,
    qty_used    INT NOT NULL DEFAULT 1,
    PRIMARY KEY (ticket_id, part_id),
    FOREIGN KEY (ticket_id)   REFERENCES repair_tickets(ticket_id),
    FOREIGN KEY (part_id)     REFERENCES parts(part_id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(supplier_id),
    CHECK (qty_used > 0)
);

CREATE TABLE reorder_suggestions (
    suggestion_id INTEGER PRIMARY KEY AUTOINCREMENT,
    part_id       INT NOT NULL,
    supplier_id   INT NOT NULL,
    suggested_qty INT NOT NULL,
    unit_price    DECIMAL(10,2) NOT NULL,
    status        TEXT CHECK (status IN ('Pending','Ordered','Received','Cancelled')) NOT NULL DEFAULT 'Pending',
    created_at    TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (part_id)     REFERENCES parts(part_id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(supplier_id)
);

CREATE TABLE warranties (
    warranty_id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id   INT NOT NULL UNIQUE,
    start_date  DATE NOT NULL,
    end_date    DATE NOT NULL,
    FOREIGN KEY (ticket_id) REFERENCES repair_tickets(ticket_id)
);

CREATE TABLE payments (
    payment_id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id  INT NOT NULL,
    amount     DECIMAL(10,2) NOT NULL,
    method     TEXT CHECK (method IN ('Cash','Card','Transfer')) NOT NULL DEFAULT 'Cash',
    paid_at    TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (ticket_id) REFERENCES repair_tickets(ticket_id)
);

-- views

CREATE VIEW v_low_stock AS
SELECT p.part_id, p.name, p.stock_qty, p.min_stock
  FROM parts p
 WHERE p.stock_qty <= p.min_stock;

-- a device that comes back while its old repair is still under warranty
CREATE VIEW v_repeat_faults AS
SELECT t2.ticket_id    AS new_ticket,
       t1.ticket_id    AS original_ticket,
       d.device_id,
       (d.brand || ' ' || d.model) AS device,
       t1.issue        AS original_issue,
       t2.issue        AS new_issue,
       t1.tech_id      AS original_tech,
       w.end_date      AS warranty_end
  FROM warranties w
  JOIN repair_tickets t1 ON t1.ticket_id = w.ticket_id
  JOIN repair_tickets t2 ON t2.device_id = t1.device_id
                        AND t2.ticket_id <> t1.ticket_id
                        AND t2.created_at >= t1.created_at
                        AND DATE(t2.created_at) BETWEEN w.start_date AND w.end_date
  JOIN devices d ON d.device_id = t1.device_id;

CREATE VIEW v_part_return_stats AS
SELECT p.part_id, p.name AS part_name, COUNT(*) AS returns_count
  FROM v_repeat_faults rf
  JOIN ticket_parts tp ON tp.ticket_id = rf.original_ticket
  JOIN parts p ON p.part_id = tp.part_id
 GROUP BY p.part_id, p.name
 ORDER BY returns_count DESC;

CREATE VIEW v_tech_return_stats AS
SELECT te.tech_id, te.name AS technician, COUNT(*) AS returns_count
  FROM v_repeat_faults rf
  JOIN technicians te ON te.tech_id = rf.original_tech
 GROUP BY te.tech_id, te.name
 ORDER BY returns_count DESC;

CREATE VIEW v_supplier_return_stats AS
SELECT s.supplier_id, s.name AS supplier, COUNT(*) AS returns_count
  FROM v_repeat_faults rf
  JOIN ticket_parts tp ON tp.ticket_id = rf.original_ticket
  JOIN suppliers s ON s.supplier_id = tp.supplier_id
 GROUP BY s.supplier_id, s.name
 ORDER BY returns_count DESC;

-- all repairs per device model, and how many of them came back under warranty
CREATE VIEW v_model_fault_stats AS
SELECT dt.name AS device_type,
       (d.brand || ' ' || d.model) AS model,
       COUNT(DISTINCT t.ticket_id) AS total_repairs,
       COUNT(DISTINCT rf.new_ticket) AS warranty_returns
  FROM repair_tickets t
  JOIN devices d       ON d.device_id = t.device_id
  JOIN device_types dt ON dt.type_id = d.type_id
  LEFT JOIN v_repeat_faults rf ON rf.new_ticket = t.ticket_id
 GROUP BY dt.name, d.brand, d.model
 ORDER BY total_repairs DESC, warranty_returns DESC;

-- latest price from every supplier for every part, cheapest gets rank 1
CREATE VIEW v_supplier_price_comparison AS
SELECT p.part_id,
       p.name  AS part_name,
       s.supplier_id,
       s.name  AS supplier,
       sp.price,
       sp.price_date,
       RANK() OVER (PARTITION BY p.part_id ORDER BY sp.price) AS price_rank
  FROM supplier_prices sp
  JOIN parts p     ON p.part_id = sp.part_id
  JOIN suppliers s ON s.supplier_id = sp.supplier_id
 WHERE sp.price_date = (SELECT MAX(sp2.price_date)
                          FROM supplier_prices sp2
                         WHERE sp2.part_id = sp.part_id
                           AND sp2.supplier_id = sp.supplier_id);

CREATE VIEW v_ticket_overview AS
SELECT t.ticket_id,
       c.name  AS customer,
       dt.name AS device_type,
       (d.brand || ' ' || d.model) AS device,
       t.issue,
       t.status,
       te.name AS technician,
       t.cost,
       t.created_at,
       t.completed_at
  FROM repair_tickets t
  JOIN devices d           ON d.device_id = t.device_id
  JOIN customers c         ON c.customer_id = d.customer_id
  JOIN device_types dt     ON dt.type_id = d.type_id
  LEFT JOIN technicians te ON te.tech_id = t.tech_id;

-- triggers

CREATE TRIGGER trg_ticket_after_insert AFTER INSERT ON repair_tickets
BEGIN
    INSERT INTO ticket_status_history (ticket_id, status) VALUES (NEW.ticket_id, NEW.status);
END;

CREATE TRIGGER trg_ticket_completed AFTER UPDATE OF status ON repair_tickets
WHEN NEW.status IN ('Ready','Delivered') AND NEW.completed_at IS NULL
BEGIN
    UPDATE repair_tickets SET completed_at = datetime('now','localtime') WHERE ticket_id = NEW.ticket_id;
END;

CREATE TRIGGER trg_ticket_history AFTER UPDATE OF status ON repair_tickets
WHEN NEW.status <> OLD.status
BEGIN
    INSERT INTO ticket_status_history (ticket_id, status) VALUES (NEW.ticket_id, NEW.status);
END;

-- warranty starts when the device is delivered, 90 days
CREATE TRIGGER trg_ticket_warranty AFTER UPDATE OF status ON repair_tickets
WHEN NEW.status = 'Delivered' AND OLD.status <> 'Delivered'
BEGIN
    INSERT OR IGNORE INTO warranties (ticket_id, start_date, end_date)
    VALUES (NEW.ticket_id, date('now','localtime'), date('now','localtime','+90 days'));
END;

CREATE TRIGGER trg_ticket_parts_before_insert BEFORE INSERT ON ticket_parts
WHEN (SELECT stock_qty FROM parts WHERE part_id = NEW.part_id) < NEW.qty_used
BEGIN
    SELECT RAISE(ABORT, 'Not enough stock for this part');
END;

-- take the part off the shelf, then suggest a reorder from the cheapest supplier if it is low
CREATE TRIGGER trg_ticket_parts_after_insert AFTER INSERT ON ticket_parts
BEGIN
    UPDATE parts SET stock_qty = stock_qty - NEW.qty_used WHERE part_id = NEW.part_id;
    INSERT INTO reorder_suggestions (part_id, supplier_id, suggested_qty, unit_price)
    SELECT p.part_id, v.supplier_id, p.reorder_qty, v.price
      FROM parts p JOIN v_supplier_price_comparison v ON v.part_id = p.part_id
     WHERE p.part_id = NEW.part_id AND p.stock_qty <= p.min_stock
       AND NOT EXISTS (SELECT 1 FROM reorder_suggestions r WHERE r.part_id = p.part_id AND r.status = 'Pending')
     ORDER BY v.price LIMIT 1;
END;

