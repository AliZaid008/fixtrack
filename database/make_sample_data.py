"""
Writes the sample data for FixTrack: one year of a busy repair shop.

    python database/make_sample_data.py

It rebuilds the data section of fixtrack.sql (MySQL) and docs/seed.sql (live site).
Every name, phone number and repair is made up. The seed is fixed, so the result is always the same.
"""
import random
from datetime import datetime, timedelta
from pathlib import Path

random.seed(20)
HERE = Path(__file__).parent
TODAY = datetime(2026, 12, 24, 18, 0)

TYPES = ["Phone", "Laptop", "Tablet", "Console"]
MEN = "Mustafa Karrar Ahmed Yousif Haider Hussein Abbas Sajjad Murtadha Zaid Omar Bilal Anas Saif Laith Hamza Tariq Ammar Firas Samir Nabil Wissam Qasim Dhiya Raed Mahdi Taha Ibrahim Salam Hayder Jaafar Muntadher Basim Adnan Faris Khalid Jawad Nawar Rami Amir".split()
WOMEN = "Zahraa Noor Hiba Fatima Maryam Sara Zainab Ruqaya Shahad Tabarak Doaa Rand Aya Mina Dunya Hawra Ghadeer Raghad Sura Yasmin Farah Lina Nada Rusul Baneen Israa Asmaa Huda Tiba Reem Dalia Hanan Samar Wasan Ola Nisreen Shaimaa Abeer Lubna Rawan".split()
LAST = "Hassan Ali Jawad Kareem Saad Raad Haider Kadhim Abbas Salman Fadhil Mahmoud Naji Rasheed Sabah Talib Hadi Jabbar Karim Nasser Aziz Majeed Hamid Latif Shakir Mousa Hashim Younis Dawood Khalaf".split()

TECHS = [("Omar Saleh", [1, 3]), ("Sara Ahmed", [2]), ("Hassan Ali", [4, 1]), ("Noor Hadi", [1, 3]), ("Ali Kareem", [2, 4]), ("Maryam Taha", [1]), ("Yasir Naji", [2, 3]), ("Dina Raad", [4])]
# chance that a part from this supplier fails again under warranty, and how its prices compare
SUPPLIERS = [("TechParts Co.", .07, 1.06), ("FastFix Supply", .33, .93), ("GadgetWorld", .10, 1.00), ("Baghdad Spares", .08, 1.04), ("Tigris Components", .05, 1.12), ("PixelHub", .14, .97)]

MODELS = {  # brand, model, how common, [(part, base price, issue, issue when it comes back)]
    1: [("Apple", "iPhone 13", 9), ("Apple", "iPhone 14", 8), ("Apple", "iPhone 12", 6), ("Samsung", "Galaxy S22", 7), ("Samsung", "Galaxy A54", 8), ("Xiaomi", "Redmi Note 12", 8), ("Google", "Pixel 7", 3)],
    2: [("Dell", "XPS 13", 5), ("Lenovo", "ThinkPad T14", 7), ("HP", "Pavilion 15", 8), ("Apple", "MacBook Air M1", 5), ("Asus", "ROG Strix G15", 4)],
    3: [("Apple", "iPad Air", 6), ("Samsung", "Galaxy Tab S8", 4), ("Lenovo", "Tab M10", 3)],
    4: [("Sony", "PlayStation 5", 8), ("Microsoft", "Xbox Series X", 4), ("Nintendo", "Switch", 5), ("Sony", "PlayStation 4", 4)],
}
PARTS = [  # name, type, model it fits, base price, labour, issue, came back with
    ("iPhone 13 Screen", 1, "iPhone 13", 46, 74, "Cracked screen", "Screen flickering after repair"),
    ("iPhone 13 Battery", 1, "iPhone 13", 19, 36, "Battery dies by noon", "Battery still drains fast"),
    ("iPhone 14 Screen", 1, "iPhone 14", 62, 88, "Screen shattered after a drop", "Lines on the new screen"),
    ("iPhone 14 Charging Port", 1, "iPhone 14", 14, 36, "Charges only at an angle", "Stopped charging again"),
    ("iPhone 12 Battery", 1, "iPhone 12", 16, 34, "Battery health at 71%", "Shuts down at 20%"),
    ("Galaxy S22 Screen", 1, "Galaxy S22", 54, 66, "Green line on the display", "Touch not working on part of the screen"),
    ("Galaxy S22 Battery", 1, "Galaxy S22", 17, 33, "Gets hot while charging", "Battery swelling"),
    ("Galaxy A54 Screen", 1, "Galaxy A54", 31, 44, "Cracked corner, touch is dead", "Dead pixels appeared"),
    ("Galaxy A54 Charging Port", 1, "Galaxy A54", 8, 27, "Cable falls out of the port", "Charging stops and starts"),
    ("Redmi Note 12 Battery", 1, "Redmi Note 12", 13, 32, "Battery swelling", "Phone turns off by itself"),
    ("Redmi Note 12 Screen", 1, "Redmi Note 12", 24, 41, "Black screen, still vibrates", "Screen goes black again"),
    ("Pixel 7 Camera", 1, "Pixel 7", 38, 47, "Camera will not focus", "Camera app crashes"),
    ("Dell XPS Battery", 2, "XPS 13", 34, 46, "Battery drains fast", "Battery not detected"),
    ("Dell XPS Keyboard", 2, "XPS 13", 41, 54, "Tea spilled on the keyboard", "Space bar sticks"),
    ("ThinkPad T14 Keyboard", 2, "ThinkPad T14", 27, 43, "Some keys do not work", "Keyboard keys stopped working again"),
    ("ThinkPad T14 Fan", 2, "ThinkPad T14", 18, 37, "Loud fan, shuts down", "Fan noise is back"),
    ("Pavilion 15 Screen", 2, "Pavilion 15", 58, 62, "Half of the screen is black", "Screen flickers when moved"),
    ("Pavilion 15 Hinge", 2, "Pavilion 15", 15, 45, "Broken hinge", "Hinge is loose again"),
    ("MacBook Air Battery", 2, "MacBook Air M1", 66, 69, "Service battery warning", "Battery warning came back"),
    ("ROG Strix SSD 1TB", 2, "ROG Strix G15", 72, 38, "Windows will not start", "Drive disappears after sleep"),
    ("iPad Air Charging Port", 3, "iPad Air", 9, 31, "Charging port damaged", "Charges very slowly"),
    ("iPad Air Screen", 3, "iPad Air", 78, 82, "Cracked glass", "Ghost touches"),
    ("Galaxy Tab S8 Screen", 3, "Galaxy Tab S8", 69, 76, "Display has a purple spot", "Purple spot is back"),
    ("Tab M10 Battery", 3, "Tab M10", 15, 30, "Turns off at 40%", "Will not hold a charge"),
    ("PS5 HDMI Port", 4, "PlayStation 5", 13, 47, "HDMI port not working", "No picture on the TV again"),
    ("PS5 Power Supply", 4, "PlayStation 5", 49, 56, "Turns off in the middle of a game", "Will not turn on"),
    ("Xbox Series X Fan", 4, "Xbox Series X", 19, 46, "Overheating and shutting down", "Overheats after an hour"),
    ("Switch Joystick", 4, "Switch", 7, 23, "Joystick drift", "Drift is back"),
    ("Switch Screen", 4, "Switch", 29, 41, "Scratched and dim screen", "Screen went blank"),
    ("PS4 Optical Drive", 4, "PlayStation 4", 33, 42, "Will not read discs", "Discs get stuck"),
]
FLOW = ["Received", "Diagnosing", "Waiting for Parts", "Repairing", "Ready", "Delivered"]

q = lambda v: "NULL" if v is None else str(v) if isinstance(v, (int, float)) else "'" + v.replace("'", "''") + "'"
ts = lambda d: d.strftime("%Y-%m-%d %H:%M:%S")
rows = {}
def add(table, cols, values):
    rows.setdefault(table, (cols, []))[1].append(values)
    return len(rows[table][1])
def in_hours(d):                                   # the shop is open 9 to 19, closed on Friday
    d = d.replace(hour=random.randint(9, 18), minute=random.randint(0, 59), second=random.randint(0, 59))
    return d + timedelta(days=1) if d.weekday() == 4 else d

for t in TYPES: add("device_types", "name", (t,))
for i, (n, sp) in enumerate(TECHS, 1):
    add("technicians", "name, phone", (n, f"0780000{i:04d}"))
    for s in sp: add("technician_specialties", "tech_id, type_id", (i, s))
for i, s in enumerate(SUPPLIERS, 1): add("suppliers", "name, phone", (s[0], f"0790000{i:04d}"))

# parts and one year of supplier prices
price = {}
sells = {}
for pid, (name, ty, _, base, *_r) in enumerate(PARTS, 1):
    some = random.sample(range(1, 7), random.randint(3, 5))
    if 2 not in some and random.random() < .75: some[0] = 2
    sells[pid] = sorted(set(some))
    for s in sells[pid]:
        for when, drift in (("2026-01-15", 1.09), ("2026-06-10", 1.04), ("2026-11-02", 1.0)):
            p = round(base * SUPPLIERS[s - 1][2] * drift * random.uniform(.97, 1.03) * 2) / 2
            price[pid, s] = p
            add("supplier_prices", "part_id, supplier_id, price, price_date", (pid, s, p, when))

# customers and their devices
names, people = set(), []
while len(people) < 80:
    n = f"{random.choice(MEN if random.random() < .56 else WOMEN)} {random.choice(LAST)}"
    if n not in names: names.add(n); people.append(n)
joined = sorted(TODAY - timedelta(days=random.randint(3, 350)) for _ in people)
devices = []
for cid, (n, j) in enumerate(zip(people, joined), 1):
    mail = n.lower().replace(" ", ".") + "@example.com" if random.random() < .8 else None
    add("customers", "name, phone, email, created_at", (n, f"0770000{cid:04d}", mail, ts(in_hours(j))))
    for _ in range(random.choices([1, 2, 3], [58, 32, 10])[0]):
        ty = random.choices([1, 2, 3, 4], [50, 24, 10, 16])[0]
        b, m, _w = random.choices(MODELS[ty], [x[2] for x in MODELS[ty]])[0]
        did = add("devices", "customer_id, type_id, brand, model, serial_no", (cid, ty, b, m, f"SN-{b[:2].upper()}{len(devices) + 1:04d}"))
        devices.append((did, cid, ty, m, j))

# repairs, oldest first
plan = []
for did, cid, ty, m, j in devices:
    d = j
    while True:
        plan.append((d, did, ty, m, None))
        d = d + timedelta(days=random.randint(96, 190))
        if d > TODAY - timedelta(days=1) or random.random() < .12: break
last = {}
for p in plan: last[p[1]] = max(p[0], last.get(p[1], p[0]))
for did, cid, ty, m, j in devices:                 # the last few days are busy
    if last[did] < TODAY - timedelta(days=95) and random.random() < .85:
        plan.append((TODAY - timedelta(days=random.uniform(.1, 6.5)), did, ty, m, None))
plan.sort(key=lambda p: p[0])

load = {i: 0 for i in range(1, 9)}
used = {i: 0 for i in range(1, len(PARTS) + 1)}
done, k = [], 0
while k < len(plan):
    d, did, ty, m, back = plan[k]; k += 1
    start = in_hours(d)
    if start > TODAY - timedelta(hours=1): start = TODAY - timedelta(minutes=random.randint(70, 500))
    fits = [i for i, p in enumerate(PARTS, 1) if p[2] == m]
    part = back[0] if back else random.choice(fits) if fits else None
    P = PARTS[part - 1] if part else None
    issue = P[6] if back else P[5] if P else random.choice(["Slow and freezing", "Will not turn on", "No sound", "Wi-Fi keeps dropping", "Needs a full clean"])
    cost = 0 if back else (round(price[part, sells[part][0]] + P[4]) // 5 * 5 if P else random.choice([15, 20, 25, 30, 35]))
    able = [i for i, t in enumerate(TECHS, 1) if ty in t[1]]
    tech = min(able, key=lambda i: (load[i] + random.random() * 2.5))
    steps, t = [("Received", start)], start
    waited = bool(P) and random.random() < .22
    for s in FLOW[1:]:
        if s == "Waiting for Parts" and not waited: continue
        t = t + timedelta(hours={"Diagnosing": random.uniform(8, 60), "Waiting for Parts": random.uniform(5, 30), "Repairing": random.uniform(60, 190) if waited else random.uniform(12, 72), "Ready": random.uniform(6, 80), "Delivered": random.uniform(3, 60)}[s])
        if t > TODAY: break
        steps.append((s, t))
    status = steps[-1][0]
    finished = next((x for s, x in steps if s == "Ready"), None)
    tid = add("repair_tickets", "device_id, tech_id, issue, status, cost, created_at, completed_at", (did, tech, issue, status, cost, ts(start), ts(finished) if finished else None))
    for s, x in steps: add("ticket_status_history", "ticket_id, status, changed_at", (tid, s, ts(x)))
    if status not in ("Ready", "Delivered"): load[tech] += 1
    if part and any(s == "Repairing" for s, _ in steps):
        # the shop buys from the cheapest most of the time
        ranked = sorted(sells[part], key=lambda s: price[part, s])
        sup = back[1] if back and random.random() < .3 else ranked[0] if random.random() < .36 else random.choice(ranked)
        add("ticket_parts", "ticket_id, part_id, supplier_id, qty_used", (tid, part, sup, 1)); used[part] += 1
    else: sup = None
    if status == "Delivered":
        x = steps[-1][1]
        add("warranties", "ticket_id, start_date, end_date", (tid, x.strftime("%Y-%m-%d"), (x + timedelta(days=90)).strftime("%Y-%m-%d")))
        if cost and not (x > TODAY - timedelta(days=20) and random.random() < .2):
            method = random.choices(["Cash", "Card", "Transfer"], [58, 27, 15])[0]
            if cost >= 90 and random.random() < .2:
                half = cost // 2
                add("payments", "ticket_id, amount, method, paid_at", (tid, half, method, ts(start)))
                add("payments", "ticket_id, amount, method, paid_at", (tid, cost - half, method, ts(x)))
            else: add("payments", "ticket_id, amount, method, paid_at", (tid, cost, method, ts(x)))
        if sup and not back and random.random() < SUPPLIERS[sup - 1][1]:
            again = x + timedelta(days=random.randint(4, 70))
            if again < TODAY - timedelta(hours=8):
                plan.append((again, did, ty, m, (part, sup))); plan[k:] = sorted(plan[k:], key=lambda p: p[0])

# what is on the shelves today, with a few of them running low
low = set(random.sample(range(1, len(PARTS) + 1), 6))
for pid, (name, ty, *_r) in enumerate(PARTS, 1):
    mn = random.choice([3, 4, 5]); re = random.choice([10, 12, 15, 20])
    add("parts", "name, compatible_type_id, stock_qty, min_stock, reorder_qty", (name, ty, random.randint(1, mn) if pid in low else random.randint(mn + 2, 22), mn, re))
    sup = min(sells[pid], key=lambda s: price[pid, s])
    for _ in range(used[pid] // 5):
        add("reorder_suggestions", "part_id, supplier_id, suggested_qty, unit_price, status, created_at", (pid, sup, re, price[pid, sup], random.choices(["Received", "Cancelled"], [92, 8])[0], ts(in_hours(TODAY - timedelta(days=random.randint(25, 320))))))
    if pid in low:
        add("reorder_suggestions", "part_id, supplier_id, suggested_qty, unit_price, status, created_at", (pid, sup, re, price[pid, sup], random.choice(["Pending", "Pending", "Ordered"]), ts(TODAY - timedelta(days=random.randint(0, 4), hours=random.randint(1, 6)))))

ORDER = ["device_types", "customers", "devices", "technicians", "technician_specialties", "suppliers", "parts", "supplier_prices", "repair_tickets", "ticket_status_history", "ticket_parts", "payments", "warranties", "reorder_suggestions"]
data = "\n\n".join(f"-- {len(rows[t][1])} rows\nINSERT INTO {t} ({rows[t][0]}) VALUES\n" + ",\n".join("(" + ", ".join(map(q, r)) + ")" for r in rows[t][1]) + ";" for t in ORDER) + "\n"
NOTE = "-- sample data: one year of a made-up shop, written by make_sample_data.py\n-- it goes in before the triggers exist, because these rows already have their real dates and history\n\n"

mysql = HERE / "fixtrack.sql"
text = mysql.read_text(encoding="utf8")
a, b = "-- >>> sample data\n", "-- <<< sample data\n"
mysql.write_text(text[: text.index(a) + len(a)] + NOTE + data + text[text.index(b):], encoding="utf8")
(HERE.parent / "docs" / "seed.sql").write_text(NOTE + data, encoding="utf8")
print({t: len(rows[t][1]) for t in ORDER}, "total", sum(len(r[1]) for r in rows.values()))
