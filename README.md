# FixTrack

**Live site: https://alizaid008.github.io/FixTrack/**

A repair shop for phones, laptops, tablets and consoles, built around its database. Every ticket is a device
on a 3D workshop floor. Drag it to the next station and the database does the rest: it writes the history,
starts the warranty, takes parts off the shelf and suggests a reorder from the cheapest supplier.

> **This is a university project.** The shop is not real, and every customer, phone number, repair and payment in it is made up.

![The workshop floor](preview.jpg)

Made by Ali Zaid Mohammed Ali for the Database Systems course, Big Data Department, College of Artificial
Intelligence, University of Baghdad. Supervised by Dr. Safaa Khalil.

## Things to try on the live site

- Drag a device to **Repairing**. Its technician walks over and starts work.
- Move one to **Ready**, then to **Delivered**. The van leaves and a 90-day warranty opens.
- Open a ticket and use 99 of a part. The database refuses.
- Press the bell, the lamp, the clock, the van, a technician or a shelf.
- Go to **Database**. Every glass tube is a foreign key. Press a table to turn it over and see its rows, watch what a
  delivery sets off, or write your own SQL.

The strip under the floor shows what the database did after each move, and which trigger or procedure did it.

## The database

14 tables, 17 foreign keys, 5 triggers, 3 procedures and 8 views, in [`database/fixtrack.sql`](database/fixtrack.sql).

| Rule | Where it lives |
|---|---|
| Every status change is kept, with its time | `trg_ticket_after_insert`, `trg_ticket_after_update` |
| The completion date sets itself | `trg_ticket_before_update` |
| Delivery opens a 90-day warranty | `trg_ticket_after_update` |
| A repair cannot use more parts than there are | `trg_ticket_parts_before_insert` |
| Low stock suggests an order from the cheapest supplier | `trg_ticket_parts_after_insert` |
| New work goes to the right skill with the fewest open jobs | `assign_technician` |
| Received orders go back on the shelf | `receive_reorder` |
| Devices that return under warranty are found | `v_repeat_faults` |
| Suppliers are compared on their latest price | `v_supplier_price_comparison` |
| Which parts, suppliers, technicians and models fail most | the four `v_..._stats` views |

The sample data is one year of a made-up shop: 80 customers, 118 devices, 248 repairs, 30 parts and
6 suppliers, about 2,750 rows. `database/make_sample_data.py` writes it. No real people are in it.

## How the live site works without a server

GitHub Pages cannot run Flask or MySQL. The live site loads the same tables, views, trigger rules and data
into SQLite, which runs inside the browser through WebAssembly ([sql.js](https://sql.js.org)). `docs/local.js`
answers the same `/api` requests that `app.py` does, so the pages do not know the difference. Each visitor
gets their own copy, and **Database > Reset the sample data** starts it again.

The procedures are the exception: SQLite has none, so `docs/local.js` runs their steps.

## Run the full version

Needs MySQL 8 and Python 3.

```
mysql -u root -p < database/fixtrack.sql
pip install -r requirements.txt
python app.py
```

Put your MySQL password in `config.py` first (or in the `FIXTRACK_PASSWORD` environment variable), then open
http://localhost:5000. Running the SQL file again resets everything to the sample data.

## Files

| Path | What it is |
|---|---|
| `database/fixtrack.sql` | The whole database |
| `database/make_sample_data.py` | Writes the sample year |
| `app.py`, `db.py`, `config.py` | The Flask API |
| `docs/` | The pages, used by both the live site and Flask |
| `docs/floor.js` | The 3D workshop, in three.js |
| `docs/engine.js` | The Database page's machine: 14 plates, 17 tubes |
| `docs/app.js` | The other pages, the ticket panel and the database strip |
| `docs/local.js`, `docs/schema.sql`, `docs/seed.sql` | The database in the browser |
| `docs/track.html`, `docs/receipt.html` | What the customer sees |
