// Catégories page: list (with number of produits), search, create, edit, delete.
// Endpoints used (see routes/categories.js in the backend):
//   GET /categories, POST /categories, PATCH /categories/:id, DELETE /categories/:id
//   GET /produits (only to count the produits of each catégorie)
import { api } from "./api.js";
import { renderLayout, setApiStatus, pageUrl } from "./layout.js";
import {
  BUTTON, loadingState, emptyState, renderError, refreshIcons, iconButtonHtml, searchInputHtml,
} from "./ui.js";
import { openFormModal, confirmAndDelete, notFoundError } from "./crud.js";
import { escapeHtml, formatDate, normalizeText, plural } from "./format.js";

let categories = [];
let produits = [];
let searchTerm = "";

const content = renderLayout({
  active: "categories",
  title: "Catégories",
  subtitle: "Organisez le catalogue en catégories",
  actions: `<button type="button" data-action="create" class="${BUTTON.primary}">
              <i data-lucide="plus" class="size-4"></i><span class="hidden sm:inline">Nouvelle catégorie</span>
            </button>`,
});

content.innerHTML = `
  <section class="rounded-xl border border-slate-200 bg-white shadow-sm">
    <div class="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
      ${searchInputHtml("Rechercher une catégorie…")}
      <p data-count class="text-sm text-slate-500"></p>
    </div>
    <div data-list></div>
  </section>`;

const listContainer = content.querySelector("[data-list]");
const countLabel = content.querySelector("[data-count]");

document.querySelector('header [data-action="create"]').addEventListener("click", () => openCategorieForm());

content.querySelector("[data-search]").addEventListener("input", (event) => {
  searchTerm = event.target.value;
  renderList();
});

listContainer.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const categorie = categories.find((c) => c.id === Number(button.dataset.id));
  if (button.dataset.action === "create") openCategorieForm();
  if (button.dataset.action === "edit" && categorie) openCategorieForm(categorie);
  if (button.dataset.action === "delete" && categorie) deleteCategorie(categorie);
});

loadCategories();

// ---------- Loading and display ----------

async function loadCategories() {
  listContainer.innerHTML = loadingState("Chargement des catégories…");
  countLabel.textContent = "";
  refreshIcons();
  try {
    [categories, produits] = await Promise.all([api.get("/categories"), api.get("/produits")]);
    setApiStatus(true);
    renderList();
  } catch (error) {
    setApiStatus(false);
    renderError(listContainer, error, loadCategories);
  }
}

const produitCount = (categorieId) => produits.filter((p) => p.categorieId === categorieId).length;

function renderList() {
  const term = normalizeText(searchTerm);
  const visible = categories.filter((c) => normalizeText(`${c.nom} ${c.description ?? ""}`).includes(term));
  countLabel.textContent = searchTerm
    ? `${visible.length} sur ${plural(categories.length, "catégorie")}`
    : plural(categories.length, "catégorie");

  if (categories.length === 0) {
    listContainer.innerHTML = emptyState({
      icon: "tags",
      title: "Aucune catégorie",
      message: "Créez une catégorie avant d'ajouter des produits : chaque produit appartient à une catégorie.",
      action: `<button type="button" data-action="create" class="${BUTTON.primary}">
                 <i data-lucide="plus" class="size-4"></i>Créer une catégorie</button>`,
    });
  } else if (visible.length === 0) {
    listContainer.innerHTML = emptyState({
      icon: "search-x",
      title: "Aucun résultat",
      message: `Aucune catégorie ne correspond à « ${searchTerm} ».`,
    });
  } else {
    listContainer.innerHTML = tableHtml(visible);
  }
  refreshIcons();
}

function tableHtml(list) {
  const rows = list.map((c) => {
    const count = produitCount(c.id);
    return `
    <tr class="hover:bg-slate-50">
      <td class="px-4 py-3">
        <div class="flex items-center gap-3">
          <span class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50">
            <i data-lucide="tag" class="size-4 text-indigo-600"></i>
          </span>
          <p class="font-medium text-slate-900">${escapeHtml(c.nom)}</p>
        </div>
      </td>
      <td class="hidden max-w-md px-4 py-3 text-slate-600 md:table-cell">
        ${c.description ? `<p class="line-clamp-2">${escapeHtml(c.description)}</p>` : '<span class="text-slate-400">Aucune description</span>'}
      </td>
      <td class="whitespace-nowrap px-4 py-3">
        ${count > 0
          ? `<a href="${pageUrl("produits", `?categorie=${c.id}`)}" class="font-medium text-indigo-600 hover:text-indigo-500">${plural(count, "produit")}</a>`
          : '<span class="text-slate-400">0 produit</span>'}
      </td>
      <td class="hidden whitespace-nowrap px-4 py-3 text-slate-500 sm:table-cell">${formatDate(c.createdAt)}</td>
      <td class="whitespace-nowrap px-4 py-3">
        <div class="flex justify-end gap-1">
          ${iconButtonHtml({ action: "edit", id: c.id, icon: "pencil", label: `Modifier ${c.nom}` })}
          ${iconButtonHtml({ action: "delete", id: c.id, icon: "trash-2", label: `Supprimer ${c.nom}`, danger: true })}
        </div>
      </td>
    </tr>`;
  }).join("");

  return `
    <div class="overflow-x-auto">
      <table class="min-w-full text-sm">
        <thead class="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" class="px-4 py-3">Catégorie</th>
            <th scope="col" class="hidden px-4 py-3 md:table-cell">Description</th>
            <th scope="col" class="px-4 py-3">Produits</th>
            <th scope="col" class="hidden px-4 py-3 sm:table-cell">Créée le</th>
            <th scope="col" class="px-4 py-3 text-right"><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">${rows}</tbody>
      </table>
    </div>`;
}

// ---------- Create / edit ----------

const FIELDS = [
  { name: "nom", label: "Nom", required: true, full: true, placeholder: "Vêtements" },
  { name: "description", label: "Description", type: "textarea", full: true, placeholder: "T-shirts, pulls et pantalons" },
];

function openCategorieForm(categorie = null) {
  const isEdit = categorie !== null;
  openFormModal({
    title: isEdit ? `Modifier « ${categorie.nom} »` : "Nouvelle catégorie",
    fields: FIELDS,
    values: categorie ?? {},
    submitLabel: isEdit ? "Enregistrer" : "Créer la catégorie",
    validate: (values) => {
      const errors = {};
      if (!values.nom) errors.nom = "Le nom est obligatoire.";
      // An empty description is sent as null: the API then clears it.
      return { data: { nom: values.nom, description: values.description || null }, errors };
    },
    send: (data) => (isEdit ? api.patch(`/categories/${categorie.id}`, data) : api.post("/categories", data)),
    successMessage: isEdit ? "Catégorie modifiée avec succès." : "Catégorie créée avec succès.",
    onSuccess: loadCategories,
    explainError: (error) => {
      if (error.status === 409) return { message: "Une catégorie porte déjà ce nom.", details: [] };
      if (error.status === 404) return notFoundError("Cette catégorie");
      return error;
    },
  });
}

// ---------- Delete ----------

function deleteCategorie(categorie) {
  const count = produitCount(categorie.id);
  const warning = count > 0
    ? `<br><span class="mt-2 block text-rose-700">Elle contient ${plural(count, "produit")} : la suppression sera refusée tant qu'ils existent.</span>`
    : "";
  confirmAndDelete({
    title: "Supprimer la catégorie",
    messageHtml: `Voulez-vous vraiment supprimer la catégorie <strong class="font-medium text-slate-900">${escapeHtml(categorie.nom)}</strong> ?${warning}`,
    path: `/categories/${categorie.id}`,
    successMessage: "Catégorie supprimée.",
    conflictMessage: "Suppression impossible : cette catégorie contient encore des produits.",
    onSuccess: loadCategories,
  });
}
