// Commandes page: list (client, date, statut, total), search, statut filter,
// details (client, lignes, total) and statut update.
// Endpoints used (see routes/commandes.js in the backend):
//   GET /commandes (includes the client), GET /commandes/:id (client, lignes, total),
//   PATCH /commandes/:id (only "statut" can change)
//   GET /lignesCommande (totals in the list), GET /produits (produit names in the details)
import { api } from "./api.js";
import { renderLayout, setApiStatus, pageUrl } from "./layout.js";
import {
  BUTTON, openModal, showToast, setButtonLoading, formErrorHtml,
  loadingState, emptyState, renderError, refreshIcons,
  iconButtonHtml, searchInputHtml, filterSelectHtml,
} from "./ui.js";
import {
  escapeHtml, formatDate, formatDateTime, formatMoney, formatPrice, toCents,
  fullName, normalizeText, plural, statutBadge, STATUTS,
} from "./format.js";

let commandes = [];
let lignes = [];
const filters = { search: "", statut: "" };

const STATUT_OPTIONS = Object.entries(STATUTS).map(([value, info]) => ({ value, label: info.label }));

const content = renderLayout({
  active: "commandes",
  title: "Commandes",
  subtitle: "Suivi des commandes et de leur statut",
});

content.innerHTML = `
  <section class="rounded-xl border border-slate-200 bg-white shadow-sm">
    <div class="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
        ${searchInputHtml("Rechercher un client ou un n° de commande…")}
        ${filterSelectHtml({ name: "statut", label: "Filtrer par statut", allLabel: "Tous les statuts", options: STATUT_OPTIONS })}
      </div>
      <p data-count class="text-sm text-slate-500"></p>
    </div>
    <div data-list></div>
  </section>`;

const listContainer = content.querySelector("[data-list]");
const countLabel = content.querySelector("[data-count]");

content.querySelector("[data-search]").addEventListener("input", (event) => {
  filters.search = event.target.value;
  renderList();
});

content.querySelector('[data-filter="statut"]').addEventListener("change", (event) => {
  filters.statut = event.target.value;
  renderList();
});

listContainer.addEventListener("click", (event) => {
  const button = event.target.closest('[data-action="view"]');
  if (button) openCommandeDetails(Number(button.dataset.id));
});

loadCommandes();

// ---------- Loading and display ----------

async function loadCommandes() {
  listContainer.innerHTML = loadingState("Chargement des commandes…");
  countLabel.textContent = "";
  refreshIcons();
  try {
    [commandes, lignes] = await Promise.all([api.get("/commandes"), api.get("/lignesCommande")]);
    setApiStatus(true);
    renderList();
  } catch (error) {
    setApiStatus(false);
    renderError(listContainer, error, loadCommandes);
  }
}

// GET /commandes has no total: add up the lignes of each commande (in cents).
function summaryOf(commandeId) {
  const own = lignes.filter((l) => l.commandeId === commandeId);
  return {
    articles: own.reduce((sum, l) => sum + l.quantite, 0),
    totalCents: own.reduce((sum, l) => sum + toCents(l.prixUnitaire) * l.quantite, 0),
  };
}

function matchesFilters(c) {
  const term = normalizeText(filters.search).replace(/^#/, "");
  const text = normalizeText(`${c.id} ${fullName(c.client)}`);
  return (!term || text.includes(term)) && (!filters.statut || c.statut === filters.statut);
}

function renderList() {
  // Most recent first.
  const visible = commandes
    .filter(matchesFilters)
    .sort((a, b) => new Date(b.dateCommande) - new Date(a.dateCommande));
  const isFiltered = filters.search || filters.statut;
  countLabel.textContent = isFiltered
    ? `${visible.length} sur ${plural(commandes.length, "commande")}`
    : plural(commandes.length, "commande");

  if (commandes.length === 0) {
    listContainer.innerHTML = emptyState({
      icon: "shopping-cart",
      title: "Aucune commande",
      message: "Les commandes enregistrées dans la base apparaîtront ici.",
    });
  } else if (visible.length === 0) {
    listContainer.innerHTML = emptyState({
      icon: "search-x",
      title: "Aucun résultat",
      message: "Aucune commande ne correspond à ces filtres.",
    });
  } else {
    listContainer.innerHTML = tableHtml(visible);
  }
  refreshIcons();
}

function tableHtml(list) {
  const rows = list.map((c) => {
    const { articles, totalCents } = summaryOf(c.id);
    return `
    <tr class="hover:bg-slate-50">
      <td class="whitespace-nowrap px-4 py-3 font-medium text-slate-900">#${escapeHtml(c.id)}</td>
      <td class="px-4 py-3 text-slate-700">${escapeHtml(fullName(c.client))}</td>
      <td class="hidden whitespace-nowrap px-4 py-3 text-slate-500 md:table-cell">${formatDate(c.dateCommande)}</td>
      <td class="whitespace-nowrap px-4 py-3">${statutBadge(c.statut)}</td>
      <td class="hidden whitespace-nowrap px-4 py-3 text-right text-slate-600 sm:table-cell">${plural(articles, "article")}</td>
      <td class="whitespace-nowrap px-4 py-3 text-right font-medium text-slate-900">${formatMoney(totalCents)}</td>
      <td class="whitespace-nowrap px-4 py-3 text-right">
        ${iconButtonHtml({ action: "view", id: c.id, icon: "eye", label: `Voir la commande #${c.id}` })}
      </td>
    </tr>`;
  }).join("");

  return `
    <div class="overflow-x-auto">
      <table class="min-w-full text-sm">
        <thead class="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" class="px-4 py-3">Commande</th>
            <th scope="col" class="px-4 py-3">Client</th>
            <th scope="col" class="hidden px-4 py-3 md:table-cell">Date</th>
            <th scope="col" class="px-4 py-3">Statut</th>
            <th scope="col" class="hidden px-4 py-3 text-right sm:table-cell">Articles</th>
            <th scope="col" class="px-4 py-3 text-right">Total</th>
            <th scope="col" class="px-4 py-3 text-right"><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">${rows}</tbody>
      </table>
    </div>`;
}

// ---------- Details and statut update ----------

// GET /commandes/:id returns the client, the lignes and the total calculated by the API.
// The lignes only contain produitId, so GET /produits gives the produit names.
async function openCommandeDetails(id) {
  const { body } = openModal({ title: `Commande #${id}`, body: loadingState(), size: "lg" });
  try {
    const [commande, produits] = await Promise.all([api.get(`/commandes/${id}`), api.get("/produits")]);
    renderDetails(body, commande, produits);
  } catch (error) {
    if (error.status === 404) loadCommandes(); // deleted meanwhile
    renderError(body, error);
  }
  refreshIcons();
}

function renderDetails(body, commande, produits) {
  const produitName = (produitId) => produits.find((p) => p.id === produitId)?.nom ?? `Produit #${produitId}`;
  const client = commande.client;

  const lignesHtml = commande.lignes.length
    ? `
      <div class="overflow-x-auto rounded-lg border border-slate-200">
        <table class="min-w-full text-sm">
          <thead class="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" class="px-4 py-2">Produit</th>
              <th scope="col" class="px-4 py-2 text-right">Qté</th>
              <th scope="col" class="hidden px-4 py-2 text-right sm:table-cell">Prix unitaire</th>
              <th scope="col" class="px-4 py-2 text-right">Sous-total</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            ${commande.lignes.map((l) => `
              <tr>
                <td class="px-4 py-2 text-slate-900">${escapeHtml(produitName(l.produitId))}</td>
                <td class="px-4 py-2 text-right text-slate-700">${escapeHtml(l.quantite)}</td>
                <td class="hidden whitespace-nowrap px-4 py-2 text-right text-slate-700 sm:table-cell">${formatPrice(l.prixUnitaire)}</td>
                <td class="whitespace-nowrap px-4 py-2 text-right font-medium text-slate-900">${formatMoney(toCents(l.prixUnitaire) * l.quantite)}</td>
              </tr>`).join("")}
          </tbody>
          <tfoot class="bg-slate-50">
            <tr>
              <td colspan="2" class="px-4 py-3 font-semibold text-slate-900 sm:hidden">Total</td>
              <td colspan="3" class="hidden px-4 py-3 font-semibold text-slate-900 sm:table-cell">Total</td>
              <td class="whitespace-nowrap px-4 py-3 text-right text-base font-semibold text-slate-900">${formatPrice(commande.total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>`
    : `<p class="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
         Cette commande ne contient encore aucune ligne.</p>`;

  body.innerHTML = `
    <div class="grid grid-cols-1 gap-4 border-b border-slate-200 px-6 py-5 sm:grid-cols-3">
      <div>
        <p class="text-xs text-slate-500">Client</p>
        <p class="mt-0.5 font-medium text-slate-900">${escapeHtml(fullName(client))}</p>
        <p class="text-sm text-slate-500">${escapeHtml(client?.email ?? "")}</p>
      </div>
      <div>
        <p class="text-xs text-slate-500">Date de la commande</p>
        <p class="mt-0.5 font-medium text-slate-900">${formatDateTime(commande.dateCommande)}</p>
      </div>
      <div>
        <p class="text-xs text-slate-500">Statut actuel</p>
        <p class="mt-1">${statutBadge(commande.statut)}</p>
      </div>
    </div>

    <form data-statut-form class="flex flex-col gap-3 border-b border-slate-200 px-6 py-5 sm:flex-row sm:items-end">
      <div class="flex-1">
        <label for="statut" class="block text-sm font-medium text-slate-700">Changer le statut</label>
        <select id="statut" name="statut"
                class="mt-1.5 block w-full rounded-lg border-0 px-3 py-2 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-inset focus:ring-indigo-600">
          ${STATUT_OPTIONS.map((o) => `<option value="${o.value}" ${o.value === commande.statut ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
        </select>
      </div>
      <button type="submit" class="${BUTTON.primary}"><i data-lucide="check" class="size-4"></i>Mettre à jour</button>
    </form>
    <div data-statut-error class="px-6 empty:hidden"></div>

    <div class="px-6 py-5">
      <div class="mb-3 flex items-center justify-between gap-3">
        <h3 class="text-xs font-semibold uppercase tracking-wide text-slate-500">Lignes (${commande.lignes.length})</h3>
        <a href="${pageUrl("lignes", `?commande=${commande.id}`)}" class="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-500">
          Gérer les lignes<i data-lucide="arrow-right" class="size-4"></i>
        </a>
      </div>
      ${lignesHtml}
    </div>`;

  body.querySelector("[data-statut-form]").addEventListener("submit", (event) => {
    event.preventDefault();
    updateStatut(body, commande, produits, event.target);
  });
  refreshIcons();
}

async function updateStatut(body, commande, produits, form) {
  const statut = form.elements.statut.value;
  const errorBox = body.querySelector("[data-statut-error]");
  errorBox.innerHTML = "";
  if (statut === commande.statut) {
    showToast("Le statut est déjà « " + STATUTS[statut].label + " ».", "error");
    return;
  }

  const button = form.querySelector('[type="submit"]');
  setButtonLoading(button, true);
  try {
    await api.patch(`/commandes/${commande.id}`, { statut });
  } catch (error) {
    setButtonLoading(button, false);
    errorBox.innerHTML = `<div class="pt-4">${formErrorHtml(
      error.status === 404 ? { message: "Cette commande n'existe plus.", details: [] } : error,
    )}</div>`;
    return;
  }

  // Only reached when the API answered with success: reload from the database.
  showToast(`Statut mis à jour : ${STATUTS[statut].label}.`);
  loadCommandes();
  try {
    renderDetails(body, await api.get(`/commandes/${commande.id}`), produits);
  } catch (error) {
    renderError(body, error);
  }
}
