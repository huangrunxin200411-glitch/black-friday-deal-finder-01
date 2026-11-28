import { deals } from "./data.js";

const money = (n) => "$" + n.toLocaleString("en-US");
const pct = (d) => Math.round((1 - d.price / d.was) * 100);

// Verdict: how real is this deal? Computed from the discount, with the
// evidence in the deal's `why` line. Kept in code so the badge can never
// disagree with the numbers on the card.
function verdict(d) {
  const p = pct(d);
  if (p >= 50) return { key: "best", label: "BEST EVER" };
  if (p >= 30) return { key: "strong", label: "STRONG DEAL" };
  if (p >= 15) return { key: "good", label: "GOOD DEAL" };
  return { key: "routine", label: "ROUTINE SALE" };
}

const $ = (id) => document.getElementById(id);
const grid = $("grid"), countEl = $("count"), emptyEl = $("empty");

const state = { q: "", cat: "All", store: "All", minDisc: 0, sort: "discount" };

// Build the filter controls from the data, so nothing is ever empty.
const cats = ["All", ...new Set(deals.map((d) => d.category))];
const stores = ["All", ...new Set(deals.map((d) => d.store))];

const catChips = $("catChips");
for (const c of cats) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "chip";
  b.textContent = c;
  b.setAttribute("aria-pressed", c === "All" ? "true" : "false");
  b.addEventListener("click", () => {
    state.cat = c;
    for (const x of catChips.children) x.setAttribute("aria-pressed", x === b ? "true" : "false");
    render();
  });
  catChips.appendChild(b);
}

const storeSel = $("storeSel");
for (const s of stores) {
  const o = document.createElement("option");
  o.value = s; o.textContent = s === "All" ? "All stores" : s;
  storeSel.appendChild(o);
}
storeSel.addEventListener("change", () => { state.store = storeSel.value; render(); });

$("discSel").addEventListener("change", (e) => { state.minDisc = Number(e.target.value); render(); });
$("sortSel").addEventListener("change", (e) => { state.sort = e.target.value; render(); });
$("q").addEventListener("input", (e) => { state.q = e.target.value.trim().toLowerCase(); render(); });
$("resetBtn").addEventListener("click", () => {
  state.q = ""; state.cat = "All"; state.store = "All"; state.minDisc = 0; state.sort = "discount";
  $("q").value = ""; storeSel.value = "All";
  $("discSel").value = "0"; $("sortSel").value = "discount";
  for (const x of catChips.children) x.setAttribute("aria-pressed", x.textContent === "All" ? "true" : "false");
  render();
});

function filtered() {
  let list = deals.filter((d) => {
    if (state.cat !== "All" && d.category !== state.cat) return false;
    if (state.store !== "All" && d.store !== state.store) return false;
    if (pct(d) < state.minDisc) return false;
    if (state.q) {
      const hay = (d.title + " " + d.store + " " + d.category).toLowerCase();
      if (!hay.includes(state.q)) return false;
    }
    return true;
  });
  const by = {
    discount: (a, b) => pct(b) - pct(a),
    savings: (a, b) => (b.was - b.price) - (a.was - a.price),
    priceAsc: (a, b) => a.price - b.price,
    priceDesc: (a, b) => b.price - a.price,
  };
  return list.sort(by[state.sort] || by.discount);
}

function card(d) {
  const v = verdict(d);
  const el = document.createElement("article");
  el.className = "card";
  const checked = new Date(d.checked);
  const when = checked.toLocaleString("en-US", { timeZone: "UTC", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  el.innerHTML = `
    <div class="meta"><span class="store">${d.store}</span><span class="cat">${d.category}</span></div>
    <h2>${d.title}</h2>
    <div class="price-row">
      <span class="now">${money(d.price)}</span>
      <span class="was">${money(d.was)}</span>
      <span class="save">${pct(d)}% off · save ${money(d.was - d.price)}</span>
    </div>
    <span class="badge ${v.key}">${v.label}</span>
    <p class="why">${d.why}</p>
    <p class="checked">Checked ${when} UTC · ${d.source}</p>
    <a class="deal-link" href="${d.url}" target="_blank" rel="noopener">See it at ${d.store} ↗</a>`;
  return el;
}

function render() {
  const list = filtered();
  grid.replaceChildren(...list.map(card));
  const total = deals.length;
  const avg = Math.round(deals.reduce((s, d) => s + pct(d), 0) / total);
  const best = Math.max(...deals.map(pct));
  countEl.textContent = list.length === total
    ? `${total} deals · average ${avg}% off · best ${best}% off`
    : `Showing ${list.length} of ${total} deals`;
  emptyEl.hidden = list.length > 0;
}

// Stats strip.
(function stats() {
  const total = deals.length;
  const avg = Math.round(deals.reduce((s, d) => s + pct(d), 0) / total);
  const best = Math.max(...deals.map(pct));
  const saved = deals.reduce((s, d) => s + (d.was - d.price), 0);
  const cells = [
    [`${total}`, "deals checked"],
    [`${avg}%`, "average discount"],
    [`${best}%`, "biggest discount"],
    [money(saved), "total savings if you bought them all"],
  ];
  $("stats").replaceChildren(...cells.map(([b, s]) => {
    const div = document.createElement("div");
    div.className = "stat";
    div.innerHTML = `<b>${b}</b><span>${s}</span>`;
    return div;
  }));
})();

render();
