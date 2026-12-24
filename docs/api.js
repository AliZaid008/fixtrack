// One way to talk to the database: Flask when the page is served by app.py, the browser copy otherwise.
const LIVE = !window.FIXTRACK_SERVER;
const ready = LIVE ? FixLocal.start() : Promise.resolve();
async function api(path, body) {
  await ready;
  if (LIVE) return FixLocal.handle(path, body);
  const res = await fetch("/" + path, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({ error: "The server did not answer" }));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}
