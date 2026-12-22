// Tableau de bord: every number is calculated from the real API lists.
// Nothing is invented: an empty database shows empty states, not fake figures.
import { api } from "./api.js";
import { renderLayout, setApiStatus, pageUrl } from "./layout.js";
import { loadingState, emptyState, renderError, refreshIcons } from "./ui.js";
import {
  escapeHtml, formatDate, formatMoney, toCents, fullName, statutBadge, stockBadge,
  plural, LOW_STOCK_THRESHOLD,
} from "./format.js";

const RECENT_ORDERS_COUNT = 5;
const LOW_STOCK_LIST_SIZE = 6;

const content = renderLayout({
  active: "dashboard",
  title: "Tableau de bord",
  subtitle: "Vue d'ensemble de la boutique",
});

loadDashboard();

async function loadDashboard() {
  content.innerHTML = loadingState("Chargement du tableau de bord…");
  refreshIcons();
  try {
    // The 5 requests are independent, so they run at the same time.
    const [clients, produits, categories, commandes, lignes] = await Promise.all([
      api.get("/clients"),
      api.get("/produits"),
      api.get("/categories"),
      api.get("/commandes"),
      api.get("/lignesCommande"),
    ]);
    setApiStatus(true);
    renderDashboard({ clients, produits, categories, commandes, lignes });
  } catch (error) {
    setApiStatus(false);
    renderError(content, error, loadDashboard);
  }
}

// GET /commandes does not return totals, so we add up the lignes of each
// commande ourselves (in cents). Result: Map { commandeId -> total in cents }.
function totalsByCommande(lignes) {
  const totals = new Map();
  for (const ligne of lignes) {
    const amount = toCents(ligne.prixUnitaire) * ligne.quantite;
    totals.set(ligne.commandeId, (totals.get(ligne.commandeId) ?? 0) + amount);
  }
  return totals;
}

function renderDashboard({ clients, produits, categories, commandes, lignes }) {
  const outOfStock = produits.filter((p) => p.stock <= 0).length;
  const pending = commandes.filter((c) => c.statut === "EN_ATTENTE").length;

  content.innerHTML = `
    <section class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Chiffres clés">
      ${statCard({ label: "Clients", value: clients.length, icon: "users", hint: "inscrits dans la boutique" })}
      ${statCard({ label: "Produits", value: produits.length, icon: "package",
        hint: produits.length ? `${plural(outOfStock, "en rupture", "en rupture")}` : "aucun produit" })}
      ${statCard({ label: "Catégories", value: categories.length, icon: "tags", hint: "pour classer les produits" })}
      ${statCard({ label: "Commandes", value: commandes.length, icon: "shopping-cart",
        hint: commandes.length ? `${pending} en attente` : "aucune commande" })}
    </section>

    <div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
      <section class="rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
        ${cardHeader("Commandes récentes", `Les ${RECENT_ORDERS_COUNT} dernières commandes`, "commandes")}
        ${recentOrdersHtml(commandes, totalsByCommande(lignes))}
      </section>

      <section class="rounded-xl border border-slate-200 bg-white shadow-sm">
        ${cardHeader("Inventaire", `Stock faible : ${LOW_STOCK_THRESHOLD} unités ou moins`, "produits")}
        ${inventoryHtml(produits)}
      </section>
    </div>

    <section class="mt-6 rounded-xl border border-slate-200 bg-white shadow-sm">
      ${cardHeader("Produits par catégorie", "Nombre de produits dans chaque catégorie", "categories")}
      ${categoriesHtml(categories, produits)}
    </section>`;
  refreshIcons();
}

function statCard({ label, value, icon, hint }) {
  return `
    <div class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div class="flex items-center justify-between">
        <p class="text-sm font-medium text-slate-500">${escapeHtml(label)}</p>
        <span class="flex size-9 items-center justify-center rounded-lg bg-indigo-50">
          <i data-lucide="${icon}" class="size-[18px] text-indigo-600"></i>
        </span>
      </div>
      <p class="mt-3 text-3xl font-semibold tracking-tight text-slate-900">${escapeHtml(value)}</p>
      <p class="mt-1 text-xs text-slate-500">${escapeHtml(hint)}</p>
    </div>`;
}

// linkPage: optional menu id (e.g. "commandes") for a "Voir tout" link.
function cardHeader(title, subtitle, linkPage = null) {
  const link = linkPage
    ? `<a href="${pageUrl(linkPage)}" class="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-500">
         Voir tout<i data-lucide="arrow-right" class="size-4"></i></a>`
    : "";
  return `
    <div class="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
      <div>
        <h2 class="text-sm font-semibold text-slate-900">${escapeHtml(title)}</h2>
        <p class="mt-0.5 text-xs text-slate-500">${escapeHtml(subtitle)}</p>
      </div>
      ${link}
    </div>`;
}

function recentOrdersHtml(commandes, totals) {
  if (commandes.length === 0) {
    return emptyState({
      icon: "shopping-cart",
      title: "Aucune commande pour le moment",
      message: "Les commandes enregistrées dans la base apparaîtront ici.",
    });
  }
  const recent = [...commandes]
    .sort((a, b) => new Date(b.dateCommande) - new Date(a.dateCommande))
    .slice(0, RECENT_ORDERS_COUNT);

  const rows = recent.map((c) => `
    <tr class="hover:bg-slate-50">
      <td class="whitespace-nowrap px-5 py-3 font-medium text-slate-900">#${escapeHtml(c.id)}</td>
      <td class="px-5 py-3 text-slate-700">${escapeHtml(fullName(c.client))}</td>
      <td class="hidden whitespace-nowrap px-5 py-3 text-slate-500 sm:table-cell">${formatDate(c.dateCommande)}</td>
      <td class="whitespace-nowrap px-5 py-3">${statutBadge(c.statut)}</td>
      <td class="whitespace-nowrap px-5 py-3 text-right font-medium text-slate-900">${formatMoney(totals.get(c.id) ?? 0)}</td>
    </tr>`).join("");

  return `
    <div class="overflow-x-auto">
      <table class="min-w-full text-sm">
        <thead class="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" class="px-5 py-3">Commande</th>
            <th scope="col" class="px-5 py-3">Client</th>
            <th scope="col" class="hidden px-5 py-3 sm:table-cell">Date</th>
            <th scope="col" class="px-5 py-3">Statut</th>
            <th scope="col" class="px-5 py-3 text-right">Total</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">${rows}</tbody>
      </table>
    </div>`;
}

function inventoryHtml(produits) {
  if (produits.length === 0) {
    return emptyState({
      icon: "package",
      title: "Aucun produit",
      message: "Ajoutez des produits pour suivre le stock ici.",
    });
  }
  const units = produits.reduce((sum, p) => sum + p.stock, 0);
  const stockValue = produits.reduce((sum, p) => sum + toCents(p.prix) * p.stock, 0);
  const outOfStock = produits.filter((p) => p.stock <= 0).length;
  const low = produits
    .filter((p) => p.stock <= LOW_STOCK_THRESHOLD)
    .sort((a, b) => a.stock - b.stock)
    .slice(0, LOW_STOCK_LIST_SIZE);

  const lowList = low.length
    ? low.map((p) => `
        <li class="flex items-center justify-between gap-3 py-2.5">
          <div class="min-w-0">
            <p class="truncate text-sm font-medium text-slate-900">${escapeHtml(p.nom)}</p>
            <p class="text-xs text-slate-500">${plural(p.stock, "unité")}</p>
          </div>
          ${stockBadge(p.stock)}
        </li>`).join("")
    : `<li class="py-3 text-sm text-slate-500">Tous les produits ont un stock suffisant.</li>`;

  return `
    <dl class="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100 text-center">
      ${miniStat("Unités", units)}
      ${miniStat("En rupture", outOfStock)}
      ${miniStat("Valeur", formatMoney(stockValue))}
    </dl>
    <div class="px-5 py-3">
      <p class="text-xs font-medium uppercase tracking-wide text-slate-500">À réapprovisionner</p>
      <ul class="divide-y divide-slate-100">${lowList}</ul>
    </div>`;
}

function miniStat(label, value) {
  return `
    <div class="px-2 py-4">
      <dt class="text-xs text-slate-500">${escapeHtml(label)}</dt>
      <dd class="mt-1 truncate text-sm font-semibold text-slate-900">${escapeHtml(value)}</dd>
    </div>`;
}

function categoriesHtml(categories, produits) {
  if (categories.length === 0) {
    return emptyState({
      icon: "tags",
      title: "Aucune catégorie",
      message: "Les catégories créées dans la base apparaîtront ici avec leur nombre de produits.",
    });
  }
  const counts = categories
    .map((cat) => ({ nom: cat.nom, count: produits.filter((p) => p.categorieId === cat.id).length }))
    .sort((a, b) => b.count - a.count);
  const max = Math.max(1, ...counts.map((c) => c.count));

  return `
    <ul class="grid grid-cols-1 gap-x-8 gap-y-4 px-5 py-5 md:grid-cols-2">
      ${counts.map((c) => `
        <li>
          <div class="flex items-center justify-between text-sm">
            <span class="truncate font-medium text-slate-700">${escapeHtml(c.nom)}</span>
            <span class="text-slate-500">${plural(c.count, "produit")}</span>
          </div>
          <div class="mt-2 h-2 rounded-full bg-slate-100">
            <div class="h-2 rounded-full bg-indigo-500" style="width: ${(c.count / max) * 100}%"></div>
          </div>
        </li>`).join("")}
    </ul>`;
}
