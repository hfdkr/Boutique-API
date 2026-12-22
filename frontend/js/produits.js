// Produits page: list with price, stock and catégorie, low-stock badges,
// search, filters (catégorie, stock level), create, edit, delete.
// Endpoints used (see routes/produits.js in the backend):
//   GET /produits (includes the catégorie), POST /produits, PATCH /produits/:id, DELETE /produits/:id
//   GET /categories (for the catégorie filter and the form)
import { api } from "./api.js";
import { renderLayout, setApiStatus, pageUrl } from "./layout.js";
import {
  BUTTON, loadingState, emptyState, renderError, refreshIcons, showToast,
  iconButtonHtml, searchInputHtml, filterSelectHtml,
} from "./ui.js";
import {
  openFormModal, confirmAndDelete, notFoundError,
  toWholeNumber, isPositiveInt, normalizePrice, isValidPrice, MAX_INT,
} from "./crud.js";
import {
  escapeHtml, formatPrice, normalizeText, plural, stockBadge, LOW_STOCK_THRESHOLD,
} from "./format.js";

let produits = [];
let categories = [];
// The catégorie filter can come from the URL: produits.html?categorie=3
const filters = {
  search: "",
  categorie: new URLSearchParams(location.search).get("categorie") ?? "",
  stock: "",
};

const STOCK_FILTERS = [
  { value: "rupture", label: "En rupture (0)" },
  { value: "faible", label: `Stock faible (1 à ${LOW_STOCK_THRESHOLD})` },
  { value: "ok", label: `En stock (plus de ${LOW_STOCK_THRESHOLD})` },
];

const content = renderLayout({
  active: "produits",
  title: "Produits",
  subtitle: "Catalogue, prix et niveaux de stock",
  actions: `<button type="button" data-action="create" class="${BUTTON.primary}">
              <i data-lucide="plus" class="size-4"></i><span class="hidden sm:inline">Nouveau produit</span>
            </button>`,
});

content.innerHTML = `
  <div data-summary class="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3"></div>
  <section class="rounded-xl border border-slate-200 bg-white shadow-sm">
    <div class="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
        ${searchInputHtml("Rechercher un produit…")}
        <div data-categorie-filter></div>
        ${filterSelectHtml({ name: "stock", label: "Filtrer par stock", allLabel: "Tous les stocks", options: STOCK_FILTERS })}
      </div>
      <p data-count class="text-sm text-slate-500"></p>
    </div>
    <div data-list></div>
  </section>`;

const listContainer = content.querySelector("[data-list]");
const countLabel = content.querySelector("[data-count]");

document.querySelector('header [data-action="create"]').addEventListener("click", () => openProduitForm());

content.querySelector("[data-search]").addEventListener("input", (event) => {
  filters.search = event.target.value;
  renderList();
});

// Both filters are <select data-filter="...">: one listener for both.
content.addEventListener("change", (event) => {
  const name = event.target.dataset.filter;
  if (!name) return;
  filters[name] = event.target.value;
  renderList();
});

listContainer.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const produit = produits.find((p) => p.id === Number(button.dataset.id));
  if (button.dataset.action === "create") openProduitForm();
  if (button.dataset.action === "edit" && produit) openProduitForm(produit);
  if (button.dataset.action === "delete" && produit) deleteProduit(produit);
});

loadProduits();

// ---------- Loading and display ----------

async function loadProduits() {
  listContainer.innerHTML = loadingState("Chargement des produits…");
  countLabel.textContent = "";
  refreshIcons();
  try {
    [produits, categories] = await Promise.all([api.get("/produits"), api.get("/categories")]);
    setApiStatus(true);
    renderCategorieFilter();
    renderSummary();
    renderList();
  } catch (error) {
    setApiStatus(false);
    renderError(listContainer, error, loadProduits);
  }
}

function renderCategorieFilter() {
  content.querySelector("[data-categorie-filter]").innerHTML = filterSelectHtml({
    name: "categorie",
    label: "Filtrer par catégorie",
    allLabel: "Toutes les catégories",
    options: categories.map((c) => ({ value: c.id, label: c.nom })),
    selected: filters.categorie,
  });
}

function stockLevel(stock) {
  if (stock <= 0) return "rupture";
  if (stock <= LOW_STOCK_THRESHOLD) return "faible";
  return "ok";
}

function renderSummary() {
  const count = (level) => produits.filter((p) => stockLevel(p.stock) === level).length;
  const card = (label, value, icon, colour) => `
    <div class="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <span class="flex size-10 items-center justify-center rounded-lg ${colour}">
        <i data-lucide="${icon}" class="size-5"></i>
      </span>
      <div>
        <p class="text-sm text-slate-500">${label}</p>
        <p class="text-xl font-semibold text-slate-900">${value}</p>
      </div>
    </div>`;
  content.querySelector("[data-summary]").innerHTML =
    card("Produits", produits.length, "package", "bg-indigo-50 text-indigo-600") +
    card("Stock faible", count("faible"), "triangle-alert", "bg-amber-50 text-amber-600") +
    card("En rupture", count("rupture"), "circle-x", "bg-rose-50 text-rose-600");
}

function matchesFilters(p) {
  const term = normalizeText(filters.search);
  const text = normalizeText(`${p.nom} ${p.description ?? ""} ${p.categorie?.nom ?? ""}`);
  return (!term || text.includes(term))
    && (!filters.categorie || p.categorieId === Number(filters.categorie))
    && (!filters.stock || stockLevel(p.stock) === filters.stock);
}

function renderList() {
  const visible = produits.filter(matchesFilters);
  const isFiltered = filters.search || filters.categorie || filters.stock;
  countLabel.textContent = isFiltered
    ? `${visible.length} sur ${plural(produits.length, "produit")}`
    : plural(produits.length, "produit");

  if (produits.length === 0) {
    listContainer.innerHTML = categories.length === 0
      ? emptyState({
        icon: "package",
        title: "Aucun produit",
        message: "Chaque produit appartient à une catégorie : créez d'abord une catégorie.",
        action: `<a href="${pageUrl("categories")}" class="${BUTTON.primary}"><i data-lucide="tags" class="size-4"></i>Aller aux catégories</a>`,
      })
      : emptyState({
        icon: "package",
        title: "Aucun produit",
        message: "Ajoutez le premier produit du catalogue.",
        action: `<button type="button" data-action="create" class="${BUTTON.primary}"><i data-lucide="plus" class="size-4"></i>Ajouter un produit</button>`,
      });
  } else if (visible.length === 0) {
    listContainer.innerHTML = emptyState({
      icon: "search-x",
      title: "Aucun résultat",
      message: "Aucun produit ne correspond à ces filtres.",
    });
  } else {
    listContainer.innerHTML = tableHtml(visible);
  }
  refreshIcons();
}

function tableHtml(list) {
  const rows = list.map((p) => `
    <tr class="hover:bg-slate-50">
      <td class="px-4 py-3">
        <p class="font-medium text-slate-900">${escapeHtml(p.nom)}</p>
        ${p.description ? `<p class="line-clamp-1 max-w-sm text-slate-500">${escapeHtml(p.description)}</p>` : ""}
      </td>
      <td class="hidden whitespace-nowrap px-4 py-3 md:table-cell">
        <span class="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
          <i data-lucide="tag" class="size-3"></i>${escapeHtml(p.categorie?.nom ?? `Catégorie #${p.categorieId}`)}
        </span>
      </td>
      <td class="whitespace-nowrap px-4 py-3 text-right font-medium text-slate-900">${formatPrice(p.prix)}</td>
      <td class="whitespace-nowrap px-4 py-3 text-right text-slate-700">${escapeHtml(p.stock)}</td>
      <td class="hidden whitespace-nowrap px-4 py-3 sm:table-cell">${stockBadge(p.stock)}</td>
      <td class="whitespace-nowrap px-4 py-3">
        <div class="flex justify-end gap-1">
          ${iconButtonHtml({ action: "edit", id: p.id, icon: "pencil", label: `Modifier ${p.nom}` })}
          ${iconButtonHtml({ action: "delete", id: p.id, icon: "trash-2", label: `Supprimer ${p.nom}`, danger: true })}
        </div>
      </td>
    </tr>`).join("");

  return `
    <div class="overflow-x-auto">
      <table class="min-w-full text-sm">
        <thead class="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" class="px-4 py-3">Produit</th>
            <th scope="col" class="hidden px-4 py-3 md:table-cell">Catégorie</th>
            <th scope="col" class="px-4 py-3 text-right">Prix</th>
            <th scope="col" class="px-4 py-3 text-right">Stock</th>
            <th scope="col" class="hidden px-4 py-3 sm:table-cell">État</th>
            <th scope="col" class="px-4 py-3 text-right"><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">${rows}</tbody>
      </table>
    </div>`;
}

// ---------- Create / edit ----------

function openProduitForm(produit = null) {
  const isEdit = produit !== null;
  if (categories.length === 0) {
    showToast("Créez d'abord une catégorie : chaque produit appartient à une catégorie.", "error");
    return;
  }
  const fields = [
    { name: "nom", label: "Nom", required: true, full: true, placeholder: "T-shirt coton bio" },
    { name: "categorieId", label: "Catégorie", type: "select", required: true, full: true,
      placeholder: "Choisir une catégorie…", options: categories.map((c) => ({ value: c.id, label: c.nom })) },
    { name: "prix", label: "Prix (DH)", required: true, inputmode: "decimal", placeholder: "19,99",
      hint: "Au maximum 2 décimales." },
    { name: "stock", label: "Stock", type: "number", min: 0, placeholder: "0", hint: "0 si laissé vide." },
    { name: "description", label: "Description", type: "textarea", full: true },
  ];
  openFormModal({
    title: isEdit ? `Modifier « ${produit.nom} »` : "Nouveau produit",
    fields,
    values: produit ? { ...produit, prix: String(produit.prix).replace(".", ",") } : {},
    submitLabel: isEdit ? "Enregistrer" : "Ajouter le produit",
    validate: validateProduit,
    send: (data) => (isEdit ? api.patch(`/produits/${produit.id}`, data) : api.post("/produits", data)),
    successMessage: isEdit ? "Produit modifié avec succès." : "Produit ajouté avec succès.",
    onSuccess: loadProduits,
    explainError: (error) => (error.status === 404 && /Produit/.test(error.message) ? notFoundError("Ce produit") : error),
  });
}

// Same rules as routes/produits.js in the backend.
function validateProduit(values) {
  const errors = {};
  const categorieId = toWholeNumber(values.categorieId);
  const prix = normalizePrice(values.prix);
  const stock = values.stock === "" ? 0 : toWholeNumber(values.stock);

  if (!values.nom) errors.nom = "Le nom est obligatoire.";
  if (!isPositiveInt(categorieId)) errors.categorieId = "Choisissez une catégorie.";
  if (!prix) errors.prix = "Le prix est obligatoire.";
  else if (!isValidPrice(prix)) errors.prix = "Prix positif, avec au maximum 2 décimales (ex. 19,99).";
  if (!Number.isInteger(stock) || stock < 0 || stock > MAX_INT) errors.stock = "Le stock doit être un nombre entier positif ou nul.";

  const data = { nom: values.nom, description: values.description || null, prix, stock, categorieId };
  return { data, errors };
}

// ---------- Delete ----------

function deleteProduit(produit) {
  confirmAndDelete({
    title: "Supprimer le produit",
    messageHtml: `Voulez-vous vraiment supprimer <strong class="font-medium text-slate-900">${escapeHtml(produit.nom)}</strong> ?
                  Cette action est définitive.`,
    path: `/produits/${produit.id}`,
    successMessage: "Produit supprimé.",
    conflictMessage: "Suppression impossible : ce produit figure dans des commandes ou des avis.",
    onSuccess: loadProduits,
  });
}
