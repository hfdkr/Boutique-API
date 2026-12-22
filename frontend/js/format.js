// Small helpers to display API data: prices, dates, statuses and safe HTML.
// They never change data, they only turn it into text for the page.

// A product with this stock or less is shown as "Stock faible".
export const LOW_STOCK_THRESHOLD = 5;

// Protects the page against HTML injection.
// Every value coming from the API goes through this function before being
// inserted with innerHTML. Example: "<b>Sara</b>" is shown as text, not in bold.
export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// The API sends prices as text ("19.99") so that no cent is lost.
// We convert them to whole cents (1999) before adding them up,
// because 0.1 + 0.2 is not exactly 0.3 in JavaScript.
export function toCents(price) {
  return Math.round(Number(price) * 100);
}

const numberFormat = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// 1999 -> "19,99 DH"
export function formatMoney(cents) {
  return `${numberFormat.format(cents / 100)} DH`;
}

// "19.99" -> "19,99 DH"
export function formatPrice(price) {
  return formatMoney(toCents(price));
}

const dateFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const dateTimeFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
});

// "2026-12-22T10:00:00.000Z" -> "22 déc. 2026"
export function formatDate(isoDate) {
  return isoDate ? dateFormat.format(new Date(isoDate)) : "—";
}

// "2026-12-22T10:00:00.000Z" -> "22 déc. 2026, 11:00"
export function formatDateTime(isoDate) {
  return isoDate ? dateTimeFormat.format(new Date(isoDate)) : "—";
}

// Order statuses exactly as the API stores them, with a French label and badge colours.
export const STATUTS = {
  EN_ATTENTE: { label: "En attente", badge: "bg-amber-50 text-amber-700 ring-amber-600/20" },
  PAYEE: { label: "Payée", badge: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  EXPEDIEE: { label: "Expédiée", badge: "bg-indigo-50 text-indigo-700 ring-indigo-600/20" },
  LIVREE: { label: "Livrée", badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  ANNULEE: { label: "Annulée", badge: "bg-rose-50 text-rose-700 ring-rose-600/20" },
};

// HTML of a small coloured badge for an order status.
export function statutBadge(statut) {
  const info = STATUTS[statut] ?? { label: statut, badge: "bg-slate-50 text-slate-700 ring-slate-600/20" };
  return badge(info.label, info.badge);
}

// Stock level of a product: out of stock, low stock or in stock.
export function stockStatus(stock) {
  if (stock <= 0) return { label: "Rupture", badge: "bg-rose-50 text-rose-700 ring-rose-600/20" };
  if (stock <= LOW_STOCK_THRESHOLD) return { label: "Stock faible", badge: "bg-amber-50 text-amber-700 ring-amber-600/20" };
  return { label: "En stock", badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" };
}

export function stockBadge(stock) {
  const info = stockStatus(stock);
  return badge(info.label, info.badge);
}

function badge(label, classes) {
  return `<span class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${classes}">${escapeHtml(label)}</span>`;
}

// 4 -> ★★★★☆ (HTML, with a text label for screen readers)
export function starsHtml(note) {
  const value = Math.max(0, Math.min(5, Number(note) || 0));
  return `<span class="whitespace-nowrap text-amber-500" role="img" aria-label="${value} sur 5">` +
    `${"★".repeat(value)}<span class="text-slate-300">${"★".repeat(5 - value)}</span></span>`;
}

// { prenom: "Sara", nom: "Alaoui" } -> "Sara Alaoui"
export function fullName(client) {
  if (!client) return "Client inconnu";
  return `${client.prenom ?? ""} ${client.nom ?? ""}`.trim();
}

// { prenom: "Sara", nom: "Alaoui" } -> "SA" (used in the round avatar)
export function initials(client) {
  const first = client?.prenom?.trim()?.[0] ?? "";
  const last = client?.nom?.trim()?.[0] ?? "";
  return (first + last).toUpperCase() || "?";
}

// "Élodie" -> "elodie": lets the search ignore upper case and accents.
export function normalizeText(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// "1 client" / "2 clients"
export function plural(count, singular, pluralForm = `${singular}s`) {
  return `${count} ${count > 1 ? pluralForm : singular}`;
}
