// Lignes de commande page: list (commande, produit, quantité, prix, sous-total),
// filter by commande, search by produit, create, edit, delete.
// Endpoints used (see routes/lignesCommande.js in the backend):
//   GET /lignesCommande, POST /lignesCommande,
//   PATCH /lignesCommande/:id (only quantite and prixUnitaire), DELETE /lignesCommande/:id
//   GET /commandes and GET /produits (names in the list and choices in the form)
import { api } from "./api.js";
import { renderLayout, setApiStatus, pageUrl } from "./layout.js";
import {
  BUTTON, loadingState, emptyState, renderError, refreshIcons, showToast,
  iconButtonHtml, searchInputHtml, filterSelectHtml,
} from "./ui.js";
import {
  openFormModal, confirmAndDelete, notFoundError,
  toWholeNumber, isPositiveInt, normalizePrice, isValidPrice,
} from "./crud.js";
import { checkQuantite, watchQuantite } from "./stock.js";
import {
  escapeHtml, formatMoney, formatPrice, toCents, fullName, normalizeText, plural, statutBadge, STATUTS,
} from "./format.js";

let lignes = [];
let commandes = [];
let produits = [];
// The commande filter can come from the URL: lignes-commande.html?commande=3
const filters = {
  search: "",
  commande: new URLSearchParams(location.search).get("commande") ?? "",
};

const content = renderLayout({
  active: "lignes",
  title: "Lignes de commande",
  subtitle: "Produits, quantités et prix de chaque commande",
  actions: `<button type="button" data-action="create" class="${BUTTON.primary}">
              <i data-lucide="plus" class="size-4"></i><span class="hidden sm:inline">Nouvelle ligne</span>
            </button>`,
});

content.innerHTML = `
  <section class="rounded-xl border border-slate-200 bg-white shadow-sm">
    <div class="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
        ${searchInputHtml("Rechercher un produit…")}
        <div data-commande-filter></div>
      </div>
      <p data-count class="text-sm text-slate-500"></p>
    </div>
    <div data-list></div>
  </section>`;

const listContainer = content.querySelector("[data-list]");
const countLabel = content.querySelector("[data-count]");

document.querySelector('header [data-action="create"]').addEventListener("click", () => openLigneForm());

content.querySelector("[data-search]").addEventListener("input", (event) => {
  filters.search = event.target.value;
  renderList();
});

content.addEventListener("change", (event) => {
  if (event.target.dataset.filter !== "commande") return;
  filters.commande = event.target.value;
  renderList();
});

listContainer.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const ligne = lignes.find((l) => l.id === Number(button.dataset.id));
  if (button.dataset.action === "create") openLigneForm();
  if (button.dataset.action === "edit" && ligne) openLigneForm(ligne);
  if (button.dataset.action === "delete" && ligne) deleteLigne(ligne);
});

loadLignes();

// ---------- Loading and display ----------

async function loadLignes() {
  listContainer.innerHTML = loadingState("Chargement des lignes de commande…");
  countLabel.textContent = "";
  refreshIcons();
  try {
    [lignes, commandes, produits] = await Promise.all([
      api.get("/lignesCommande"), api.get("/commandes"), api.get("/produits"),
    ]);
    setApiStatus(true);
    renderCommandeFilter();
    renderList();
  } catch (error) {
    setApiStatus(false);
    renderError(listContainer, error, loadLignes);
  }
}

const findCommande = (id) => commandes.find((c) => c.id === id);
const findProduit = (id) => produits.find((p) => p.id === id);
const produitName = (id) => findProduit(id)?.nom ?? `Produit #${id}`;
const commandeLabel = (c) => `#${c.id} — ${fullName(c.client)} (${STATUTS[c.statut]?.label ?? c.statut})`;
const subtotalCents = (l) => toCents(l.prixUnitaire) * l.quantite;

function renderCommandeFilter() {
  content.querySelector("[data-commande-filter]").innerHTML = filterSelectHtml({
    name: "commande",
    label: "Filtrer par commande",
    allLabel: "Toutes les commandes",
    options: commandes.map((c) => ({ value: c.id, label: commandeLabel(c) })),
    selected: filters.commande,
  });
}

function renderList() {
  const term = normalizeText(filters.search);
  const visible = lignes.filter((l) =>
    (!filters.commande || l.commandeId === Number(filters.commande))
    && (!term || normalizeText(produitName(l.produitId)).includes(term)));
  const isFiltered = filters.search || filters.commande;
  countLabel.textContent = isFiltered
    ? `${visible.length} sur ${plural(lignes.length, "ligne")}`
    : plural(lignes.length, "ligne");

  if (lignes.length === 0) {
    listContainer.innerHTML = emptyState({
      icon: "list-ordered",
      title: "Aucune ligne de commande",
      message: commandes.length && produits.length
        ? "Ajoutez un produit à une commande pour créer la première ligne."
        : "Il faut au moins une commande et un produit pour créer une ligne.",
      action: commandes.length && produits.length
        ? `<button type="button" data-action="create" class="${BUTTON.primary}"><i data-lucide="plus" class="size-4"></i>Ajouter une ligne</button>`
        : `<a href="${pageUrl("produits")}" class="${BUTTON.secondary}"><i data-lucide="package" class="size-4"></i>Voir les produits</a>`,
    });
  } else if (visible.length === 0) {
    listContainer.innerHTML = emptyState({
      icon: "search-x",
      title: "Aucun résultat",
      message: "Aucune ligne ne correspond à ces filtres.",
    });
  } else {
    listContainer.innerHTML = tableHtml(visible);
  }
  refreshIcons();
}

function tableHtml(list) {
  const rows = list.map((l) => {
    const commande = findCommande(l.commandeId);
    return `
    <tr class="hover:bg-slate-50">
      <td class="px-4 py-3">
        <p class="font-medium text-slate-900">#${escapeHtml(l.commandeId)}</p>
        <p class="text-slate-500">${escapeHtml(commande ? fullName(commande.client) : "")}</p>
      </td>
      <td class="hidden px-4 py-3 md:table-cell">${commande ? statutBadge(commande.statut) : ""}</td>
      <td class="px-4 py-3 text-slate-900">${escapeHtml(produitName(l.produitId))}</td>
      <td class="whitespace-nowrap px-4 py-3 text-right text-slate-700">${escapeHtml(l.quantite)}</td>
      <td class="hidden whitespace-nowrap px-4 py-3 text-right text-slate-700 sm:table-cell">${formatPrice(l.prixUnitaire)}</td>
      <td class="whitespace-nowrap px-4 py-3 text-right font-medium text-slate-900">${formatMoney(subtotalCents(l))}</td>
      <td class="whitespace-nowrap px-4 py-3">
        <div class="flex justify-end gap-1">
          ${iconButtonHtml({ action: "edit", id: l.id, icon: "pencil", label: `Modifier la ligne ${produitName(l.produitId)}` })}
          ${iconButtonHtml({ action: "delete", id: l.id, icon: "trash-2", label: `Supprimer la ligne ${produitName(l.produitId)}`, danger: true })}
        </div>
      </td>
    </tr>`;
  }).join("");

  // When one commande is selected, show its total under the table.
  const footer = filters.commande ? `
    <tfoot class="bg-slate-50">
      <tr>
        <td colspan="5" class="px-4 py-3 text-right font-semibold text-slate-900">Total de la commande #${escapeHtml(filters.commande)}</td>
        <td class="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-900">
          ${formatMoney(list.reduce((sum, l) => sum + subtotalCents(l), 0))}</td>
        <td></td>
      </tr>
    </tfoot>` : "";

  return `
    <div class="overflow-x-auto">
      <table class="min-w-full text-sm">
        <thead class="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" class="px-4 py-3">Commande</th>
            <th scope="col" class="hidden px-4 py-3 md:table-cell">Statut</th>
            <th scope="col" class="px-4 py-3">Produit</th>
            <th scope="col" class="px-4 py-3 text-right">Qté</th>
            <th scope="col" class="hidden px-4 py-3 text-right sm:table-cell">Prix unitaire</th>
            <th scope="col" class="px-4 py-3 text-right">Sous-total</th>
            <th scope="col" class="px-4 py-3 text-right"><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">${rows}</tbody>
        ${footer}
      </table>
    </div>`;
}

// ---------- Create / edit ----------

function openLigneForm(ligne = null) {
  const isEdit = ligne !== null;
  if (!isEdit && (commandes.length === 0 || produits.length === 0)) {
    showToast("Il faut au moins une commande et un produit pour créer une ligne.", "error");
    return;
  }

  // The API does not allow changing the commande or the produit of a ligne,
  // so in edit mode both are shown but disabled.
  const fields = [
    { name: "commandeId", label: "Commande", type: "select", required: true, full: true, disabled: isEdit,
      placeholder: "Choisir une commande…", options: commandes.map((c) => ({ value: c.id, label: commandeLabel(c) })) },
    { name: "produitId", label: "Produit", type: "select", required: true, full: true, disabled: isEdit,
      placeholder: "Choisir un produit…",
      options: produits.map((p) => ({ value: p.id, label: `${p.nom} — ${formatPrice(p.prix)} (stock : ${p.stock})` })) },
    { name: "quantite", label: "Quantité", type: "number", required: true, min: 1, placeholder: "1" },
    { name: "prixUnitaire", label: "Prix unitaire (DH)", required: true, inputmode: "decimal", placeholder: "19,99",
      hint: isEdit ? "Prix enregistré au moment de la commande." : "Rempli avec le prix du produit, modifiable." },
  ];

  const values = isEdit
    ? { ...ligne, prixUnitaire: String(ligne.prixUnitaire).replace(".", ",") }
    : { commandeId: filters.commande };

  const { form } = openFormModal({
    title: isEdit ? `Modifier la ligne — ${produitName(ligne.produitId)}` : "Nouvelle ligne de commande",
    fields,
    values,
    submitLabel: isEdit ? "Enregistrer" : "Ajouter la ligne",
    validate: (v) => validateLigne(v, isEdit, quantiteCheck.stock),
    send: (data) => (isEdit ? api.patch(`/lignesCommande/${ligne.id}`, data) : api.post("/lignesCommande", data)),
    successMessage: isEdit ? "Ligne modifiée avec succès." : "Ligne ajoutée avec succès.",
    onSuccess: loadLignes,
    explainError: (error) => {
      if (error.status === 409) {
        return { message: "Ce produit est déjà dans cette commande : modifiez plutôt la quantité de la ligne existante.", details: [] };
      }
      if (error.status === 404 && error.message === "Ressource introuvable") return notFoundError("Cette ligne");
      return error; // e.g. "Commande 3 introuvable" or "Produit 5 introuvable"
    },
  });

  // Live check of the quantity against the chosen produit's stock.
  const quantiteCheck = watchQuantite(form, {
    stock: isEdit ? findProduit(ligne.produitId)?.stock ?? null : null,
    showAtOnce: isEdit,
  });
  const checkStock = (produitId) => refreshStock(produitId, quantiteCheck);

  // Choosing a produit fills the price with the produit's current price.
  if (!isEdit) {
    form.elements.produitId.addEventListener("change", (event) => {
      const produit = findProduit(Number(event.target.value));
      if (produit) form.elements.prixUnitaire.value = String(produit.prix).replace(".", ",");
      checkStock(produit?.id ?? null);
    });
  } else {
    checkStock(ligne.produitId);
  }
}

// Gives the quantity check the stock loaded with the page at once,
// then the current stock read from GET /produits/:id.
let latestStockRequest = 0;
async function refreshStock(produitId, quantite) {
  quantite.setStock(findProduit(produitId)?.stock ?? null);
  if (produitId === null) return;

  const request = ++latestStockRequest;
  try {
    const produit = await api.get(`/produits/${produitId}`);
    if (request !== latestStockRequest) return; // another produit was chosen meanwhile
    produits = produits.map((p) => (p.id === produit.id ? { ...p, stock: produit.stock } : p));
    quantite.setStock(produit.stock);
  } catch {
    // Keep the stock loaded with the page: the check still runs with it.
  }
}

// Same rules as routes/lignesCommande.js in the backend, plus the stock check.
function validateLigne(values, isEdit, stock) {
  const errors = {};
  const { quantite, error: quantiteError } = checkQuantite(values.quantite, stock);
  const prixUnitaire = normalizePrice(values.prixUnitaire);

  if (quantiteError) errors.quantite = quantiteError;
  if (!prixUnitaire) errors.prixUnitaire = "Le prix unitaire est obligatoire.";
  else if (!isValidPrice(prixUnitaire)) errors.prixUnitaire = "Prix positif, avec au maximum 2 décimales (ex. 19,99).";

  if (isEdit) return { data: { quantite, prixUnitaire }, errors };

  const commandeId = toWholeNumber(values.commandeId);
  const produitId = toWholeNumber(values.produitId);
  if (!isPositiveInt(commandeId)) errors.commandeId = "Choisissez une commande.";
  if (!isPositiveInt(produitId)) errors.produitId = "Choisissez un produit.";
  return { data: { commandeId, produitId, quantite, prixUnitaire }, errors };
}

// ---------- Delete ----------

function deleteLigne(ligne) {
  confirmAndDelete({
    title: "Supprimer la ligne",
    messageHtml: `Retirer <strong class="font-medium text-slate-900">${escapeHtml(produitName(ligne.produitId))}</strong>
                  (× ${escapeHtml(ligne.quantite)}) de la commande #${escapeHtml(ligne.commandeId)} ?`,
    path: `/lignesCommande/${ligne.id}`,
    successMessage: "Ligne supprimée.",
    onSuccess: loadLignes,
  });
}
