// The dashboard around the workshop floor: numbers, pages, the ticket drawer and the database ledger.
import { createFloor } from "./floor.js";

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const day = (s) => (s ? new Date(String(s).replace(" ", "T")).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");
const stamp = (s) => day(s) + ", " + String(s).slice(11, 16);
const STATUSES = ["Received", "Diagnosing", "Waiting for Parts", "Repairing", "Ready", "Delivered"];
const col = (s) => `var(--s-${s.split(" ")[0]})`, st = (s) => `<span class="st" style="--c:${col(s)}">${esc(s)}</span>`;
const PAGES = [["floor", "Floor"], ["tickets", "Tickets"], ["people", "People"], ["stock", "Stock"], ["insights", "Insights"], ["database", "Database"]];
const S = { page: "floor", more: {}, filter: "All", find: "", who: "", tickets: [], look: null, floor: null };

const art = (type) => `<svg class="dev" viewBox="0 0 60 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round">${{
  Phone: '<rect x="19" y="3" width="22" height="42" rx="4" fill="#9cc3bd"/><path d="M27 8h6M28 40h4"/>', Tablet: '<rect x="8" y="6" width="44" height="36" rx="4" fill="#e3c88f"/><path d="M47 22v4"/>',
  Laptop: '<path d="M13 7h34v25H13z" fill="#cbd6cd"/><path d="M4 41l9-9h34l9 9z" fill="#f0e2c8"/>', Console: '<path d="M8 17c0-4 3-6 7-6h30c4 0 7 2 7 6l3 17c1 6-5 8-8 4l-6-7H19l-6 7c-3 4-9 2-8-4z" fill="#e5a78f"/><path d="M19 17v8M15 21h8"/><circle cx="41" cy="18" r="1.6"/><circle cx="45" cy="23" r="1.6"/>' }[type] || ""}</svg>`;

/* ---------- sound, made in code ---------- */
const snd = { on: true, ctx: null, init() { if (!this.ctx) try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { this.on = false; } this.ctx && this.ctx.state === "suspended" && this.ctx.resume(); },
  tone(f, d = .12, v = .12, type = "sine", to = f, wait = 0) { const c = this.ctx; if (!this.on || !c || c.state !== "running") return; const t = c.currentTime + wait, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(c.destination); o.start(t); o.stop(t + d); },
  hiss(d = .08, v = .08, f = 3000) { const c = this.ctx; if (!this.on || !c || c.state !== "running") return; const b = c.createBuffer(1, c.sampleRate * d, c.sampleRate), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length); const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); q.type = "bandpass"; q.frequency.value = f; g.gain.value = v; s.buffer = b; s.connect(q).connect(g).connect(c.destination); s.start(); },
  tap() { this.tone(420, .05, .07, "triangle", 260); }, land() { this.tone(130, .16, .28, "sine", 55); this.hiss(.05, .1, 900); }, bell() { [1760, 2637, 3520].forEach((f, i) => this.tone(f, 1.3, .09 / (i + 1))); }, spark() { this.hiss(.05, .03, 5200); },
  good() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, .3, .08, "triangle", f, i * .07)); }, bad() { this.tone(190, .28, .14, "sawtooth", 90); }, horn() { this.tone(330, .22, .1, "square", 330); this.tone(415, .3, .08, "square", 415, .02); }, door() { this.hiss(.5, .05, 420); }, coin() { this.tone(988, .08, .1, "square"); this.tone(1319, .35, .1, "square", 1319, .08); } };
addEventListener("pointerdown", () => snd.init(), { capture: true });
$("#sound").onclick = (e) => { snd.on = !snd.on; e.target.textContent = "Sound " + (snd.on ? "on" : "off"); e.target.setAttribute("aria-pressed", snd.on); };

/* ---------- small helpers ---------- */
let toastT; const toast = (m, bad) => { const t = $("#toast"); t.textContent = m; t.className = "on" + (bad ? " bad" : ""); clearTimeout(toastT); toastT = setTimeout(() => (t.className = bad ? "bad" : ""), 3200); };
let sayT; const say = (html, x, y) => { const e = $("#say"); e.hidden = true; void e.offsetWidth; e.innerHTML = html; e.hidden = false; e.style.left = Math.min(x + 14, innerWidth - 300) + "px"; e.style.top = Math.max(80, y - 90) + "px"; clearTimeout(sayT); sayT = setTimeout(() => (e.hidden = true), 3200); };
const count = (el, to, f = (v) => Math.round(v)) => { const from = Number(el.dataset.v || 0); el.dataset.v = to; if (from === to) { el.textContent = f(to); return; } const t0 = performance.now(); (function go(n) { const k = Math.min(1, (n - t0) / 900), e = 1 - (1 - k) ** 4; el.textContent = f(from + (to - from) * e); if (k < 1) requestAnimationFrame(go); })(t0); };

/* ---------- the ledger: compare the tables before and after, and say what changed ---------- */
const lines = []; let before = null;
function write(text, code, bad) { const li = document.createElement("li"); li.className = "new" + (bad ? " bad" : ""); li.innerHTML = esc(text) + `<code>${esc(code)}</code>`; $$("#lines .new").forEach((l) => l.classList.remove("new")); $("#lines").prepend(li); while ($("#lines").children.length > 9) $("#lines").lastChild.remove(); }
async function diff() {
  const a = await api("api/ledger"), b = before; before = a; if (!b) return; const out = [], fresh = (k, id) => a[k].filter((r) => !b[k].some((q) => q[id] >= r[id])).reverse();
  fresh("history", "history_id").forEach((h) => out.push([`Ticket #${h.ticket_id} is now ${h.status}. A history row was added.`, "trg_ticket_after_update"]));
  const done = new Set(b.completed.map((r) => r.ticket_id)); a.completed.forEach((r) => done.has(r.ticket_id) || out.push([`Completion time set on #${r.ticket_id}.`, "trg_ticket_before_update"]));
  fresh("warranties", "warranty_id").forEach((w) => out.push([`90-day warranty opened for #${w.ticket_id}, until ${day(w.end_date)}.`, "trg_ticket_after_update"]));
  const was = Object.fromEntries(b.parts.map((p) => [p.part_id, p.stock_qty])); a.parts.forEach((p) => p.stock_qty !== was[p.part_id] && out.push([`${p.name}: stock ${was[p.part_id]} to ${p.stock_qty}.`, p.stock_qty < was[p.part_id] ? "trg_ticket_parts_after_insert" : "receive_reorder()"]));
  fresh("reorders", "suggestion_id").forEach((r) => out.push([`Stock is low, so ${r.suggested_qty} × ${r.part} were suggested from ${r.supplier}, the cheapest.`, "trg_ticket_parts_after_insert"]));
  const tw = Object.fromEntries(b.tech.map((t) => [t.ticket_id, t.name])); a.tech.forEach((t) => { if (!(t.ticket_id in tw)) out.push([`${t.name || "Nobody"} got #${t.ticket_id}: right skill, fewest open jobs.`, "assign_technician()"]); else if (tw[t.ticket_id] !== t.name) out.push([`#${t.ticket_id} moved from ${tw[t.ticket_id]} to ${t.name}.`, "assign_technician()"]); });
  fresh("payments", "payment_id").forEach((p) => out.push([`${money(p.amount)} received for #${p.ticket_id} by ${p.method.toLowerCase()}.`, "INSERT INTO payments"]));
  out.forEach((l, i) => setTimeout(() => { write(...l); snd.tap(); }, 250 + i * 340)); return out.length;
}

/* ---------- numbers along the bottom ---------- */
async function figures() {
  const s = await api("api/summary"), f = $("#figures");
  if (!f.children.length) { f.innerHTML = `<button data-f="Open"><b></b><span>repairs<br>in progress</span></button><button data-f="Ready"><b></b><span>ready to<br>pick up</span></button><button data-f="Returns" class="alert"><b></b><span>came back<br>under warranty</span></button><button data-go="stock" class="alert"><b></b><span>parts running<br>low</span></button><div class="money"><p><span>Collected <strong></strong></span><span>Still owed <strong></strong></span></p><div class="bar"><i style="width:0"></i></div></div>`; }
  $$("#figures>button b").forEach((b, i) => count(b, [s.open_tickets, s.ready, s.warranty_returns, s.low_stock][i]));
  const m = $$("#figures strong"); count(m[0], s.revenue, money.bind(null)); count(m[1], Math.max(0, s.billed - s.revenue), (v) => money(Math.round(v))); $("#figures .bar i").style.width = Math.min(100, s.billed ? s.revenue / s.billed * 100 : 100) + "%";
}
async function refresh(prefer) {
  const [t, p, te, l] = await Promise.all([api("api/tickets"), api("api/parts"), api("api/technicians"), api("api/lookups")]); S.tickets = t; S.look = l; S.parts = p;
  S.wall = S.wall || [...p].sort((a, b) => b.low - a.low || a.part_id - b.part_id).slice(0, 8).map((q) => q.part_id); S.floor.setParts(S.wall.map((id) => p.find((q) => q.part_id === id))); S.floor.setTickets(t); S.floor.setTechs(te); if (prefer) S.floor.placeTechs(prefer); figures(); if (S.page !== "floor") draw(false);
}
/* every change goes through here */
async function act(path, body, ok) {
  try { const r = await api(path, body); await diff(); await refresh(r && r.ticket_id); if (r && r.ticket_id && $("#drawer").classList.contains("on")) drawer(r); ok && ok(r); return r; }
  catch (e) { snd.bad(); toast(e.message, true); write(e.message + ". Nothing was saved.", /stock/i.test(e.message) ? "trg_ticket_parts_before_insert" : "rolled back", true); refresh(); }
}
const move = (t, status) => act(`api/tickets/${t.ticket_id}/status`, { status }, () => { if (status === "Ready") { snd.good(); toast(`#${t.ticket_id} is ready for ${t.customer}`); } if (status === "Delivered") { snd.horn(); toast(`#${t.ticket_id} is on its way, with a 90-day warranty`); } });

/* ---------- ticket drawer ---------- */
async function open(id) { snd.tap(); try { drawer(await api("api/tickets/" + id)); S.floor.focus(id); } catch (e) { toast(e.message, true); } }
const shut = () => { $("#drawer").classList.remove("on"); S.floor.focus(null); };
function drawer(t) {
  const d = $("#drawer"), at = STATUSES.indexOf(t.status), been = new Set(t.history.map((h) => h.status)), paid = t.payments.reduce((a, p) => a + p.amount, 0), fits = S.look.parts.filter((p) => p.device_type === t.device_type);
  d.innerHTML = `<button class="x">Close</button><div class="no">#${t.ticket_id}</div><h2>${esc(t.device)}</h2><p>${esc(t.issue)}</p>
  <div class="steps">${STATUSES.map((s, i) => `<button data-s="${s}" class="${i === at ? "c" : been.has(s) ? "d" : ""}" style="--c:${col(s)}">${s}</button>`).join("")}</div>
  ${t.return_of ? `<p class="flag">Back under warranty. The first repair was #${t.return_of.original_ticket}, “${esc(t.return_of.original_issue)}”.</p>` : t.warranty ? `<p class="flag ok">Under warranty until ${day(t.warranty.end_date)} ${String(t.warranty.end_date).slice(0, 4)}.</p>` : ""}
  <h3>People</h3><div class="pair"><span>Customer</span><b>${esc(t.customer)}</b></div><div class="pair"><span>Technician</span><b>${esc(t.technician || "Nobody yet")}</b></div>
  <h3>Parts used</h3>${t.parts.map((p) => `<div class="pair"><span>${esc(p.part)} from ${esc(p.supplier)}</span><b>× ${p.qty_used}</b></div>`).join("") || '<p class="note">None so far.</p>'}
  <form class="f2" id="fp"><select aria-label="Part">${fits.map((p) => `<option value="${p.part_id}">${esc(p.name)} (${p.stock_qty} left)</option>`).join("")}</select><select aria-label="Supplier">${S.look.suppliers.map((s) => `<option value="${s.supplier_id}">${esc(s.name)}</option>`).join("")}</select><input type="number" min="1" value="1" aria-label="How many"><button class="btn small">Use</button></form>
  <h3>Money</h3><div class="pair"><span>Price</span><b>${money(t.cost)}</b></div>${t.payments.map((p) => `<div class="pair"><span>${esc(p.method)}, ${day(p.paid_at)}</span><b>${money(p.amount)}</b></div>`).join("")}<div class="pair"><span>Still owed</span><b>${money(Math.max(0, t.cost - paid))}</b></div>
  ${t.cost > paid ? `<form class="f2 p" id="fm"><input type="number" step="0.5" min="0" value="${t.cost - paid}" aria-label="Amount"><select aria-label="Method"><option>Cash</option><option>Card</option><option>Transfer</option></select><button class="btn small">Take payment</button></form>` : ""}
  <h3>History</h3>${t.history.map((h) => `<div class="pair">${st(h.status)}<span>${stamp(h.changed_at)}</span></div>`).join("")}
  <div class="acts"><button class="btn small ghost" id="re">Find another technician</button><a class="btn small ghost" style="text-decoration:none;color:inherit" target="_blank" rel="noopener" href="receipt.html?ticket=${t.ticket_id}">Receipt</a><a class="btn small ghost" style="text-decoration:none;color:inherit" target="_blank" rel="noopener" href="track.html?ticket=${t.ticket_id}&amp;phone=${encodeURIComponent(t.phone || "")}">What the customer sees</a></div>`;
  d.classList.add("on"); $(".x", d).onclick = () => { snd.tap(); shut(); };
  $$(".steps button", d).forEach((b) => (b.onclick = () => b.dataset.s !== t.status && move(t, b.dataset.s)));
  $("#fp").onsubmit = (e) => { e.preventDefault(); const [p, s, q] = e.target.elements; act(`api/tickets/${t.ticket_id}/parts`, { part_id: +p.value, supplier_id: +s.value, qty: +q.value }, () => snd.land()); };
  if ($("#fm")) $("#fm").onsubmit = (e) => { e.preventDefault(); const [a, m] = e.target.elements; act(`api/tickets/${t.ticket_id}/payments`, { amount: +a.value, method: m.value }, () => snd.coin()); };
  $("#re").onclick = () => act(`api/tickets/${t.ticket_id}/assign`, {}, (r) => toast(r.technician === t.technician ? `${r.technician} is still the best match` : `Now with ${r.technician}`));
}

/* ---------- new ticket ---------- */
function newTicket() {
  const L = S.look, D = $("#dialog"); let kind = L.device_types.find((d) => d.name === "Phone") || L.device_types[0];
  D.innerHTML = `<h2>What came in?</h2><form class="form"><div class="kinds full">${["Phone", "Laptop", "Tablet", "Console"].map((n) => `<button type="button" data-k="${n}" aria-pressed="${n === kind.name}">${art(n)}${n}</button>`).join("")}</div>
  <label class="full">Customer<select name="c">${L.customers.map((c) => `<option value="${c.customer_id}">${esc(c.name)}, ${c.phone}</option>`).join("")}<option value="">Someone new</option></select></label>
  <label class="nw" hidden>Name<input name="n"></label><label class="nw" hidden>Phone<input name="p" placeholder="07xxxxxxxxx"></label>
  <label>Brand<input name="b" required placeholder="Apple"></label><label>Model<input name="m" required placeholder="iPhone 15"></label><label class="full">What is wrong with it?<input name="i" required placeholder="Does not charge"></label><label>Price<input name="x" type="number" min="0" step="0.5" value="50"></label><div style="display:flex;gap:14px;align-items:end;justify-content:end"><button type="button" class="btn small ghost" id="no">Cancel</button><button class="btn">Put it on the floor</button></div></form>`;
  const f = $("form", D); $$("[data-k]", D).forEach((b) => (b.onclick = () => { snd.tap(); kind = L.device_types.find((d) => d.name === b.dataset.k); $$("[data-k]", D).forEach((q) => q.setAttribute("aria-pressed", q === b)); }));
  f.c.onchange = () => $$(".nw", D).forEach((n) => (n.hidden = !!f.c.value)); $("#no").onclick = () => D.close();
  f.onsubmit = async (e) => { e.preventDefault(); const r = await act("api/tickets", { customer_id: +f.c.value || null, customer: { name: f.n.value.trim(), phone: f.p.value.trim() }, device: { type_id: kind.type_id, brand: f.b.value.trim(), model: f.m.value.trim() }, issue: f.i.value.trim(), cost: +f.x.value }); if (r) { D.close(); go("floor"); snd.land(); toast(`#${r.ticket_id} landed. ${r.technician || "Nobody"} is on the way.`); } };
  D.showModal();
}

/* ---------- pages ---------- */
const head = (h, p) => `<div class="head"><h1>${h}</h1><p>${p}</p></div>`;
const more = (k, n, top) => (n > top ? `<button class="btn small ghost" style="margin-top:22px" data-more="${k}" data-n="${top + 40}">Show more, ${n - top} left</button>` : "");
const V = {
  tickets() {
    const f = S.filter, q = S.find.toLowerCase(), top = S.more.tickets || 30, all = S.tickets, is = { All: () => true, Open: (t) => !["Ready", "Delivered"].includes(t.status), Returns: (t) => t.warranty_return }, rows = all.filter(is[f] || ((t) => t.status === f)).filter((t) => !q || [t.customer, t.device, t.issue, t.technician, "#" + t.ticket_id].some((v) => String(v || "").toLowerCase().includes(q)));
    return head(`${all.length} tickets, ${all.filter(is.Open).length} still open`, "Every device that came through the door, newest first. Press one to open it.") + `<div><div class="filters">${["All", "Open", "Returns", ...STATUSES].map((s) => `<button data-filter="${s}" aria-pressed="${s === f}">${s}</button>`).join("")}<input id="find" placeholder="Customer, device or problem" value="${esc(S.find)}" aria-label="Search tickets"></div>
    ${rows.slice(0, top).map((t) => `<button class="row tk" data-ticket="${t.ticket_id}"><span class="id">#${t.ticket_id}</span>${art(t.device_type)}<span><b>${esc(t.device)}</b><small>${esc(t.customer)}</small></span><span>${esc(t.issue)}${t.warranty_return ? '<small class="back">Back under warranty</small>' : ""}</span><span>${esc((t.technician || "").split(" ")[0])}<small>${day(t.created_at)}</small></span>${st(t.status)}<b class="r">${money(t.cost)}</b></button>`).join("") || '<p class="note" style="padding:30px 10px">No ticket matches that.</p>'}${more("tickets", rows.length, top)}</div>`;
  },
  async people() {
    const [te, cu] = await Promise.all([api("api/technicians"), api("api/customers")]), busy = [...te].sort((a, b) => b.open_jobs - a.open_jobs), low = busy[busy.length - 1], coat = ["#cf4b28", "#3f7fa0", "#c99538", "#4f9a5d", "#9c4a6b", "#5a8f8a", "#e07a2f", "#6b6f8a"], skin = ["#d9a06f", "#e6b78e", "#c68b5b"], who = S.who.toLowerCase(), cr = cu.filter((c) => !who || c.name.toLowerCase().includes(who) || c.phone.includes(who)), top = S.more.people || 15;
    return head(`${esc(low.name.split(" ")[0])} has room for the next one`, `New repairs go to whoever can fix that kind of device and has the fewest open jobs. The rule lives in assign_technician.`) + `<div class="crew">${te.map((t, i) => `<button data-tech="${esc(t.name)}"><div class="t"><h3>${esc(t.name)}</h3><p>Repairs ${esc((t.specialties || "").toLowerCase().replace(", ", "s and "))}s</p><div class="pips">${"<i></i>".repeat(t.open_jobs)}</div><p class="tot">${t.finished} finished, ${t.returns} came back</p></div>
      <svg viewBox="0 0 128 176"><path d="M22 176v-58c0-20 14-32 42-32s42 12 42 32v58z" fill="${coat[i % 8]}"/><path d="M42 176v-62h44v62z" fill="#efe5d2"/><path class="arm" d="M96 100l22 46" stroke="${coat[i % 8]}" stroke-width="19" stroke-linecap="round"/><circle cx="64" cy="54" r="29" fill="${skin[i % 3]}"/><path d="M35 50a29 29 0 0 1 58 0z" fill="${coat[i % 8]}"/><path d="M60 50h42v-6H60z" fill="#16211c" opacity=".35"/><circle cx="55" cy="61" r="3" fill="#16211c"/><circle cx="75" cy="61" r="3" fill="#16211c"/><path d="M57 71q8 7 16 0" stroke="#16211c" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg></button>`).join("")}</div>
    <div class="key"><span><i style="background:var(--brass)"></i>One open job</span></div>
    <div class="sec"><div class="filters" style="justify-content:space-between"><h2>${cu.length} customers</h2><input id="who" placeholder="Name or phone" value="${esc(S.who)}" aria-label="Search customers"></div>${cr.slice(0, top).map((c) => `<button class="row cu" data-cust="${c.customer_id}"><span><b>${esc(c.name)}</b><small>${esc(c.email || "")}</small></span><span>${esc(c.phone)}</span><span>${c.devices} device${c.devices === 1 ? "" : "s"}</span><span>${c.repairs} repair${c.repairs === 1 ? "" : "s"}</span><b class="r">${money(c.spent)}</b></button>`).join("")}${more("people", cr.length, top)}</div>`;
  },
  async stock() {
    const [p, pr, ro] = await Promise.all([api("api/parts"), api("api/prices"), api("api/reorders")]), low = p.filter((q) => q.low), by = {}; pr.forEach((r) => (by[r.part_name] = by[r.part_name] || []).push(r)); const lo = (r, q) => { const a = r[0].price, z = r[r.length - 1].price; return 7 + (z > a ? (q.price - a) / (z - a) : 0) * 86; }, sc = { "FastFix Supply": "var(--red)", "GadgetWorld": "var(--brass)", "TechParts Co.": "var(--pine2)", "Baghdad Spares": "#3f7fa0", "Tigris Components": "#9c4a6b", "PixelHub": "#e07a2f" }, bp = Object.entries(by), pt = S.more.stock || 10, live = ro.filter((r) => ["Pending", "Ordered"].includes(r.status));
    return head(low.length ? `${low.length} shel${low.length === 1 ? "f is" : "ves are"} nearly empty` : "Every shelf is stocked", "Each box is one unit. When a repair takes the last safe one, the database picks the cheapest supplier and suggests an order.") + `<div class="shelf">${[...p].sort((a, b) => b.low - a.low || a.part_id - b.part_id).map((q) => `<div class="bin ${q.low ? "low" : ""}"><div class="boxes">${Array.from({ length: Math.min(q.stock_qty, 24) }, (_, i) => `<i style="animation-delay:${i * .025}s"></i>`).join("")}</div><h3>${esc(q.name)}<b>${q.stock_qty}</b></h3><p class="note">Reorders at ${q.min_stock}. Cheapest: ${esc(q.best_supplier)}, ${money(q.best_price)}</p></div>`).join("")}</div>
    <div class="cols"><div class="sec"><h2>What each supplier charges</h2>${bp.slice(0, pt).map(([n, r]) => `<div class="price"><b>${esc(n)}</b><div class="axis">${r.map((q) => `<span class="${q.price_rank === 1 ? "best" : ""}" title="${esc(q.supplier)}" style="--c:${sc[q.supplier] || "var(--ink)"};left:${lo(r, q)}%">${q.price_rank === 1 || q === r[r.length - 1] ? money(q.price) : "&nbsp;"}</span>`).join("")}</div></div>`).join("")}${more("stock", bp.length, pt)}<div class="key">${Object.entries(sc).map(([n, c]) => `<span><i style="background:${c};border-radius:50%"></i>${n}</span>`).join("")}</div></div>
    <div class="sec"><h2>Orders to place</h2>${live.map((r) => `<div class="row ro"><span><b>${r.suggested_qty} × ${esc(r.part)}</b><small>${esc(r.supplier)}, ${r.status.toLowerCase()}</small></span><b>${money(r.total)}</b><span class="acts" style="margin:0">${r.status === "Pending" ? `<button class="btn small ghost" data-re="${r.suggestion_id}/order">Order</button>` : ""}<button class="btn small" data-re="${r.suggestion_id}/receive">Received</button></span></div>`).join("") || '<p class="note">Nothing to order.</p>'}</div></div>`;
  },
  async insights() {
    const [i, su] = await Promise.all([api("api/insights"), api("api/suppliers")]), by = [...su].sort((a, b) => b.return_rate - a.return_rate), w = by[0], mc = Math.max(...su.map((s) => s.cheapest_for), 1), mr = Math.max(...su.map((s) => s.return_rate), 1), rest = by.slice(1).reduce((a, s) => [a[0] + s.returns, a[1] + s.parts_installed], [0, 0]), cheapest = w.cheapest_for === mc && w.returns > 0, mm = Math.max(...i.models.map((m) => m.total_repairs), 1), bar = (rows, n, v, m) => `<div class="bars">${rows.map((r) => `<div><span>${esc(r[n])}</span><i style="--w:${r[v] / m * 100}%;--r:${r.warranty_returns !== undefined ? r.warranty_returns / r[v] * 100 : 100}%"><u></u></i><b>${r[v]}</b></div>`).join("") || '<p class="note">Nothing has come back yet.</p>'}</div>`;
    return `<div class="claim"><div><h1>${cheapest ? `${esc(w.name)} is the cheapest. Its parts also fail the most.` : `${esc(w.name)} has the parts that fail most often.`}</h1><p>It has the best price on ${w.cheapest_for} of ${S.parts.length} parts, but ${w.return_rate}% of the ones we fitted came back under warranty. For everyone else it is ${Math.round(rest[0] / Math.max(rest[1], 1) * 100)}%.</p></div><div class="sup">${by.map((s) => `<div><p><span>${esc(s.name)}</span><span>${s.return_rate}%</span></p><div class="two"><i style="--w:${s.cheapest_for / mc * 100}%"></i><i style="--w:${s.return_rate / mr * 100}%"></i></div></div>`).join("")}<p style="margin-top:12px;font-size:15px;font-weight:500">White: parts where it is cheapest. Black: share that came back.</p></div></div>
    <div class="cols"><div class="sec"><h2>Which devices we see most</h2>${bar(i.models.slice(0, 9), "model", "total_repairs", mm)}<div class="key"><span><i style="background:var(--pine2)"></i>Repairs</span><span><i style="background:var(--red)"></i>Of those, back under warranty</span></div></div><div class="sec"><h2>Parts that came back</h2>${bar(i.parts.slice(0, 9), "part_name", "returns_count", Math.max(...i.parts.map((p) => p.returns_count), 1))}</div></div>
    <div class="sec"><h2>Repairs that did not hold</h2>${i.repeat_faults.slice(0, S.more.insights || 8).map((r) => `<button class="row loop" data-ticket="${r.new_ticket}"><span><b>#${r.original_ticket} ${esc(r.original_issue)}</b><small>${esc(r.device)}</small></span><svg viewBox="0 0 52 20" fill="none" stroke="#cf4b28" stroke-width="3"><path d="M2 10h42M36 3l8 7-8 7"/></svg><span><b>#${r.new_ticket} ${esc(r.new_issue)}</b></span><span class="note">Covered until ${day(r.warranty_end)}</span></button>`).join("") || '<p class="note">None. Every repair held.</p>'}${more("insights", i.repeat_faults.length, S.more.insights || 8)}<p class="note" style="margin-top:16px">The shop, its customers and these numbers are sample data.</p></div>`;
  },
  database() {
    return head("Fourteen tables, and the rules live inside them", "Press a table to follow its foreign keys. The page only sends requests. History, stock, warranties and reorders are the database’s own work.") + `<svg id="er" viewBox="0 0 1300 690"></svg>
    <div class="sec"><h2>Rules the database enforces</h2><div class="rules">${[["Nothing moves without a trace", "Every status change writes a history row, with the time.", "trg_ticket_after_update"], ["No part, no repair", "Using more parts than there are in stock is refused.", "trg_ticket_parts_before_insert"], ["Low shelves refill themselves", "At the minimum, an order is suggested from the cheapest supplier.", "trg_ticket_parts_after_insert"], ["Delivery starts the warranty", "90 days, one per ticket, enforced by a UNIQUE key.", "warranties.ticket_id"], ["Work spreads out evenly", "Right skill first, then the fewest open jobs.", "assign_technician"], ["Repeat faults are found, not reported", "A view joins warranties to later tickets on the same device.", "v_repeat_faults"]].map(([a, b, c]) => `<div><h3>${a}</h3><p>${b}</p><code>${c}</code></div>`).join("")}</div></div>
    ${LIVE ? `<div class="sec"><h2>Ask it yourself</h2><div class="sql"><div class="pre">${Object.keys(ASK).map((k) => `<button data-ask="${k}">${k}</button>`).join("")}<button data-reset style="color:var(--red)">Reset the sample data</button></div><div><textarea id="q" spellcheck="false" aria-label="SQL"></textarea><div class="go"><button class="btn" id="runq">Run</button><span class="note" id="qinfo">This is your own copy, in your browser. Break it if you like.</span></div><div class="tw" id="qout"></div></div></div><p class="note" style="margin-top:20px">The project is written for MySQL 8. This live site runs the same tables, views and trigger rules in SQLite, so it needs no server.</p></div>` : ""}`;
  },
};
const ASK = {
  "Devices that came back": "SELECT new_ticket, device, original_issue, new_issue, warranty_end\nFROM v_repeat_faults\nORDER BY new_ticket DESC;",
  "Cheapest supplier per part": "SELECT part_name, supplier, price\nFROM v_supplier_price_comparison\nWHERE price_rank = 1;",
  "Try to use 99 screens": "INSERT INTO ticket_parts (ticket_id, part_id, supplier_id, qty_used)\nVALUES (5, 1, 2, 99);",
  "Days each repair took": "SELECT ticket_id, device, status,\n       ROUND(JULIANDAY(completed_at) - JULIANDAY(created_at), 1) AS days\nFROM v_ticket_overview\nWHERE completed_at IS NOT NULL\nORDER BY days DESC;",
  "Money by technician": "SELECT te.name, COUNT(*) AS repairs, SUM(t.cost) AS value\nFROM repair_tickets t JOIN technicians te USING (tech_id)\nGROUP BY te.name ORDER BY value DESC;",
};

/* ---------- the schema drawing ---------- */
const ER = { customers: [30, 40, "customer_id|name|phone|email"], devices: [270, 40, "device_id|customer_id →|type_id →|brand, model|serial_no"], device_types: [270, 290, "type_id|name"], technician_specialties: [270, 440, "tech_id →|type_id →"], technicians: [30, 380, "tech_id|name|phone"], repair_tickets: [530, 40, "ticket_id|device_id →|tech_id →|issue|status|cost"], ticket_status_history: [790, 30, "history_id|ticket_id →|status|changed_at"], payments: [1050, 30, "payment_id|ticket_id →|amount|method"], warranties: [1050, 230, "warranty_id|ticket_id → (one)|end_date"], ticket_parts: [530, 330, "ticket_id →|part_id →|supplier_id →|qty_used"], parts: [530, 520, "part_id|name|type_id →|stock, minimum"], suppliers: [1050, 520, "supplier_id|name|phone"], supplier_prices: [790, 530, "price_id|part_id →|supplier_id →|price"], reorder_suggestions: [790, 300, "suggestion_id|part_id →|supplier_id →|suggested_qty|status"] };
const FK = [["devices", "customers"], ["devices", "device_types"], ["technician_specialties", "technicians"], ["technician_specialties", "device_types"], ["repair_tickets", "devices"], ["repair_tickets", "technicians"], ["ticket_status_history", "repair_tickets"], ["parts", "device_types"], ["supplier_prices", "parts"], ["supplier_prices", "suppliers"], ["ticket_parts", "repair_tickets"], ["ticket_parts", "parts"], ["ticket_parts", "suppliers"], ["reorder_suggestions", "parts"], ["reorder_suggestions", "suppliers"], ["warranties", "repair_tickets"], ["payments", "repair_tickets"]];
function drawER() {
  const w = 214, h = (n) => 38 + ER[n][2].split("|").length * 21 + 8, side = (n, toX) => { const [x, y] = ER[n]; return [toX > x + w / 2 ? x + w : x, y + h(n) / 2, toX > x + w / 2 ? 1 : -1]; };
  $("#er").innerHTML = FK.map(([a, b]) => { const ax = ER[a][0], bx = ER[b][0]; if (ax === bx) { const x = ax + w / 2, up = ER[a][1] > ER[b][1], y1 = up ? ER[a][1] : ER[a][1] + h(a), y2 = up ? ER[b][1] + h(b) : ER[b][1]; return `<path data-a="${a}" data-b="${b}" d="M${x} ${y1}C${x} ${(y1 + y2) / 2} ${x} ${(y1 + y2) / 2} ${x} ${y2}"/>`; } const [x1, y1, s1] = side(a, bx + w / 2), [x2, y2, s2] = side(b, ax + w / 2), c = Math.max(26, Math.abs(x2 - x1) / 2); return `<path data-a="${a}" data-b="${b}" d="M${x1} ${y1}C${x1 + s1 * c} ${y1} ${x2 + s2 * c} ${y2} ${x2} ${y2}"/>`; }).join("") + Object.entries(ER).map(([n, [x, y, f]]) => `<g class="tb" data-t="${n}" tabindex="0" role="button" transform="translate(${x} ${y})"><rect width="${w}" height="${h(n)}" rx="4"/><rect class="h" width="${w}" height="32" rx="4"/><text x="12" y="22" font-size="${n.length > 18 ? 15.5 : 17}" font-weight="800">${n}</text>${f.split("|").map((q, i) => `<text x="12" y="${54 + i * 21}" font-size="15" font-weight="${i ? 450 : 750}">${q}</text>`).join("")}</g>`).join("");
  $$("#er .tb").forEach((g) => (g.onclick = g.onfocus = () => pick(g.dataset.t)));
}
function pick(n) { const e = $("#er"); snd.tap(); e.classList.add("pick"); const on = new Set([n]); $$("path", e).forEach((p) => { const y = p.dataset.a === n || p.dataset.b === n; p.classList.toggle("on", y); if (y) { on.add(p.dataset.a); on.add(p.dataset.b); } }); $$(".tb", e).forEach((g) => g.classList.toggle("on", on.has(g.dataset.t))); }
async function runSQL() { const o = $("#qout"), inf = $("#qinfo"); try { const r = FixLocal.sql($("#q").value); inf.textContent = r.columns.length ? `${r.rows.length} row${r.rows.length === 1 ? "" : "s"} in ${r.ms.toFixed(1)} ms` : `Done in ${r.ms.toFixed(1)} ms`; o.innerHTML = r.columns.length ? `<table><thead><tr>${r.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${r.rows.slice(0, 200).map((q) => `<tr>${q.map((v) => `<td>${v === null ? "null" : esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : ""; snd.tap(); if (!r.columns.length) { await diff(); const k = $("#q").value; await refreshQuiet(); $("#q").value = k; } } catch (e) { snd.bad(); inf.textContent = "The database refused: " + e.message; o.innerHTML = ""; write(e.message, "refused", true); } }
async function refreshQuiet() { const p = S.page; S.page = "floor"; await refresh(); S.page = p; }

/* ---------- moving between pages ---------- */
let turn = 0;
async function draw(fresh) { const me = ++turn, html = await V[S.page](); if (me !== turn) return; const p = $("#page"), y = $("#sheet").scrollTop; p.classList.toggle("in", fresh); p.innerHTML = html; $("#sheet").scrollTop = fresh ? 0 : y; if (S.page === "database") { drawER(); if (LIVE) $("#q").value = Object.values(ASK)[0]; } }
async function go(id) {
  if (!V[id] && id !== "floor") id = "floor"; if (S.page === id && $("#nav [aria-current]")) return; S.page = id; if (location.hash.slice(1) !== id) history.replaceState(null, "", "#" + id);
  $$("#nav button").forEach((b) => (b.dataset.go === id ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"))); shut(); $("#tip").hidden = true; const sh = $("#sheet"); snd.door();
  if (id === "floor") { S.floor.run(true); sh.classList.remove("on"); setTimeout(() => S.page === "floor" && (sh.hidden = true), 760); return; }
  await draw(true); if (sh.hidden) { sh.hidden = false; void sh.offsetWidth; } sh.classList.add("on"); setTimeout(() => S.page !== "floor" && S.floor.run(false), 800);
}
document.addEventListener("click", async (e) => {
  const q = (s) => e.target.closest(s); let b;
  if ((b = q("[data-go]"))) return go(b.dataset.go); if ((b = q("#figures [data-f]"))) { S.filter = b.dataset.f; S.page === "tickets" ? draw(true) : go("tickets"); return; }
  if ((b = q("[data-ticket]"))) return open(+b.dataset.ticket); if ((b = q("[data-filter]"))) { S.filter = b.dataset.filter; snd.tap(); return draw(false); }
  if ((b = q("[data-more]"))) { S.more[b.dataset.more] = +b.dataset.n; snd.tap(); return draw(false); }
  if ((b = q("[data-tech]"))) { S.filter = "All"; S.find = b.dataset.tech; return go("tickets"); }
  if ((b = q("[data-re]"))) { const rc = b.dataset.re.endsWith("receive"); return act("api/reorders/" + b.dataset.re, {}, () => { if (rc) { snd.good(); toast("Boxes are on the shelf"); } else toast("Ordered"); }); }
  if ((b = q("[data-ask]"))) { $("#q").value = ASK[b.dataset.ask]; return runSQL(); } if (q("#runq")) return runSQL();
  if (q("[data-reset]")) { await FixLocal.reset(); before = null; await diff(); await refreshQuiet(); $("#lines").innerHTML = ""; return toast("Fresh copy of the sample data"); }
  if ((b = q("[data-cust]"))) { const c = await api("api/customers/" + b.dataset.cust), D = $("#dialog"); snd.tap(); D.innerHTML = `<h2>${esc(c.name)}</h2><p class="note">${esc(c.phone)}${c.email ? ", " + esc(c.email) : ""}</p><div style="margin:18px 0">${c.tickets.map((t) => `<div class="pair"><span>#${t.ticket_id} ${esc(t.device)}, ${esc(t.issue)}</span>${st(t.status)}</div>`).join("")}</div><button class="btn small ink" onclick="this.closest('dialog').close()">Close</button>`; D.showModal(); }
});
document.addEventListener("input", (e) => { if (e.target.id === "who") { S.who = e.target.value; const at = e.target.selectionStart; draw(false).then(() => { const f = $("#who"); f.focus(); f.setSelectionRange(at, at); }); }
  if (e.target.id === "find") { S.find = e.target.value; const at = e.target.selectionStart; draw(false).then(() => { const f = $("#find"); f.focus(); f.setSelectionRange(at, at); }); } });
addEventListener("keydown", (e) => { if (e.key === "Escape") { if ($("#drawer").classList.contains("on")) shut(); else S.floor.skip(); } if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && e.target.id === "q") runSQL(); });
addEventListener("hashchange", () => go(location.hash.slice(1) || "floor"));
$("#newBtn").onclick = () => { snd.tap(); newTicket(); };

/* ---------- start ---------- */
$("#nav").innerHTML = PAGES.map(([id, n], i) => `<button data-go="${id}"><small>0${i + 1}</small>${n}</button>`).join("");
document.body.classList.add("pre"); let night = false;
await Promise.race([document.fonts.load("900 90px Archivo"), new Promise((r) => setTimeout(r, 3000))]).catch(() => {});
S.floor = createFloor($("#floor"), {
  move, open, refresh: () => refresh(), lift: () => { snd.tone(300, .12, .1, "triangle", 620); $("#hint").style.opacity = 0; }, land: () => snd.land(), spark: () => snd.spark(),
  hover(h, x, y) { const t = $("#tip"); if (!h) { t.hidden = true; return; } if (h.ticket) t.innerHTML = `<b>#${h.ticket.ticket_id} ${esc(h.ticket.device)}</b><span>${esc(h.ticket.issue)}</span>`; else if (h.tech) t.innerHTML = `<b>${esc(h.tech.name)}</b><span>${h.tech.open_jobs} open, ${h.tech.finished} finished</span>`; else { const p = S.parts.find((q) => q.part_id === h.part); t.innerHTML = `<b>${esc(p.name)}</b><span>${p.stock_qty} in stock, reorders at ${p.min_stock}</span>`; } t.hidden = false; t.style.left = Math.min(x + 18, innerWidth - 290) + "px"; t.style.top = Math.min(y + 18, innerHeight - 90) + "px"; },
  tech(t, x, y) { snd.tone(520, .1, .1, "triangle", 760); snd.tone(760, .14, .1, "triangle", 900, .1); say(`<b>${esc(t.name.split(" ")[0])}</b>${t.open_jobs ? `I have ${t.open_jobs} job${t.open_jobs === 1 ? "" : "s"} open.` : "Nothing on my bench. Send me one!"}`, x, y); },
  part(id) { const p = S.parts.find((q) => q.part_id === id); snd.hiss(.12, .12, 700); toast(`${p.name}: ${p.stock_qty} in stock${p.low ? ", running low" : ""}`); }, bell() { snd.bell(); setTimeout(newTicket, 450); }, lamp() { night = !night; snd.tone(900, .05, .1, "square", 500); S.floor.night(night); document.body.classList.toggle("night", night); }, van() { snd.horn(); }, clock() { snd.hiss(.6, .05, 2400); toast("Waiting for parts always feels longer than it is"); }, station(s) { S.filter = s; go("tickets"); },
  ready() { document.body.classList.remove("pre"); },
});
window.FIX = S;
(async () => {
  try { await Promise.all([ready, document.fonts.load("800 90px Archivo").catch(() => {})]); await diff(); await refresh(); await new Promise((r) => setTimeout(r, 900)); $("#veil").classList.add("up"); before.history.slice(0, 4).reverse().forEach((h) => write(`Ticket #${h.ticket_id} moved to ${h.status}.`, "ticket_status_history")); $$("#lines li").forEach((l) => l.classList.remove("new")); setTimeout(() => $("#veil").remove(), 1300); const h = location.hash.slice(1); if (h && h !== "floor") { S.floor.skip(); go(h); } else go("floor"); }
  catch (e) { console.error(e); $("#veilText").textContent = "The shop could not open: " + e.message; }
})();
