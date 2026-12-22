// Avis page: customer reviews with rating, client, produit and comment.
// Search, filter by note, create, edit (note and comment), delete.
// Endpoints used (see routes/avis.js in the backend):
//   GET /avis (includes client and produit), POST /avis, PATCH /avis/:id, DELETE /avis/:id
//   GET /clients and GET /produits (choices in the form)
import { api } from "./api.js";
import { renderLayout, setApiStatus } from "./layout.js";
import {
  BUTTON, loadingState, emptyState, renderError, refreshIcons, showToast,
  iconButtonHtml, searchInputHtml, filterSelectHtml,
} from "./ui.js";
import { openFormModal, confirmAndDelete, notFoundError, toWholeNumber, isPositiveInt } from "./crud.js";
import { escapeHtml, formatDate, fullName, initials, normalizeText, plural, starsHtml } from "./format.js";

let avis = [];
let clients = [];
let produits = [];
const filters = { search: "", note: "" };

const NOTES = [
  { value: 5, label: "5 — Excellent" },
  { value: 4, label: "4 — Très bien" },
  { value: 3, label: "3 — Correct" },
  { value: 2, label: "2 — Décevant" },
  { value: 1, label: "1 — Mauvais" },
];

const content = renderLayout({
  active: "avis",
  title: "Avis",
  subtitle: "Ce que les clients pensent des produits",
  actions: `<button type="button" data-action="create" class="${BUTTON.primary}">
              <i data-lucide="plus" class="size-4"></i><span class="hidden sm:inline">Nouvel avis</span>
            </button>`,
});

content.innerHTML = `
  <div data-summary class="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2"></div>
  <section class="rounded-xl border border-slate-200 bg-white shadow-sm">
    <div class="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
        ${searchInputHtml("Rechercher un client, un produit, un mot…")}
        ${filterSelectHtml({ name: "note", label: "Filtrer par note", allLabel: "Toutes les notes", options: NOTES })}
      </div>
      <p data-count class="text-sm text-slate-500"></p>
    </div>
    <div data-list></div>
  </section>`;

const listContainer = content.querySelector("[data-list]");
const countLabel = content.querySelector("[data-count]");

document.querySelector('header [data-action="create"]').addEventListener("click", () => openAvisForm());

content.querySelector("[data-search]").addEventListener("input", (event) => {
  filters.search = event.target.value;
  renderList();
});

content.querySelector('[data-filter="note"]').addEventListener("change", (event) => {
  filters.note = event.target.value;
  renderList();
});

listContainer.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const item = avis.find((a) => a.id === Number(button.dataset.id));
  if (button.dataset.action === "create") openAvisForm();
  if (button.dataset.action === "edit" && item) openAvisForm(item);
  if (button.dataset.action === "delete" && item) deleteAvis(item);
});

loadAvis();

// ---------- Loading and display ----------

async function loadAvis() {
  listContainer.innerHTML = loadingState("Chargement des avis…");
  countLabel.textContent = "";
  refreshIcons();
  try {
    [avis, clients, produits] = await Promise.all([api.get("/avis"), api.get("/clients"), api.get("/produits")]);
    setApiStatus(true);
    renderSummary();
    renderList();
  } catch (error) {
    setApiStatus(false);
    renderError(listContainer, error, loadAvis);
  }
}

function renderSummary() {
  const average = avis.length ? avis.reduce((sum, a) => sum + a.note, 0) / avis.length : 0;
  const averageText = avis.length
    ? new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(average) + " / 5"
    : "—";
  content.querySelector("[data-summary]").innerHTML = `
    <div class="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <span class="flex size-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600"><i data-lucide="star" class="size-5"></i></span>
      <div>
        <p class="text-sm text-slate-500">Note moyenne</p>
        <p class="flex items-center gap-2 text-xl font-semibold text-slate-900">${averageText}
          ${avis.length ? `<span class="text-base">${starsHtml(Math.round(average))}</span>` : ""}</p>
      </div>
    </div>
    <div class="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <span class="flex size-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><i data-lucide="message-square" class="size-5"></i></span>
      <div>
        <p class="text-sm text-slate-500">Avis publiés</p>
        <p class="text-xl font-semibold text-slate-900">${avis.length}</p>
      </div>
    </div>`;
}

function matchesFilters(a) {
  const term = normalizeText(filters.search);
  const text = normalizeText(`${fullName(a.client)} ${a.produit?.nom ?? ""} ${a.commentaire ?? ""}`);
  return (!term || text.includes(term)) && (!filters.note || a.note === Number(filters.note));
}

function renderList() {
  // Most recent first.
  const visible = avis.filter(matchesFilters).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const isFiltered = filters.search || filters.note;
  countLabel.textContent = isFiltered ? `${visible.length} sur ${plural(avis.length, "avis", "avis")}` : plural(avis.length, "avis", "avis");

  if (avis.length === 0) {
    listContainer.innerHTML = emptyState({
      icon: "star",
      title: "Aucun avis",
      message: produits.length
        ? "Les avis des clients sur les produits apparaîtront ici."
        : "Un avis concerne un produit : ajoutez d'abord des produits au catalogue.",
      action: clients.length && produits.length
        ? `<button type="button" data-action="create" class="${BUTTON.primary}"><i data-lucide="plus" class="size-4"></i>Ajouter un avis</button>`
        : "",
    });
  } else if (visible.length === 0) {
    listContainer.innerHTML = emptyState({ icon: "search-x", title: "Aucun résultat", message: "Aucun avis ne correspond à ces filtres." });
  } else {
    listContainer.innerHTML = `<ul class="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">${visible.map(cardHtml).join("")}</ul>`;
  }
  refreshIcons();
}

function cardHtml(a) {
  const produitNom = a.produit?.nom ?? `Produit #${a.produitId}`;
  return `
    <li class="flex flex-col rounded-lg border border-slate-200 p-4 transition hover:shadow-md">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          ${starsHtml(a.note)}
          <p class="mt-1 truncate text-sm font-semibold text-slate-900">${escapeHtml(produitNom)}</p>
        </div>
        <div class="flex shrink-0 gap-1">
          ${iconButtonHtml({ action: "edit", id: a.id, icon: "pencil", label: `Modifier l'avis sur ${produitNom}` })}
          ${iconButtonHtml({ action: "delete", id: a.id, icon: "trash-2", label: `Supprimer l'avis sur ${produitNom}`, danger: true })}
        </div>
      </div>
      <p class="mt-3 flex-1 text-sm leading-6 ${a.commentaire ? "text-slate-700" : "italic text-slate-400"}">
        ${a.commentaire ? escapeHtml(a.commentaire) : "Aucun commentaire."}
      </p>
      <div class="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <span class="flex size-6 items-center justify-center rounded-full bg-indigo-50 text-[10px] font-semibold text-indigo-700">${escapeHtml(initials(a.client))}</span>
        <span class="truncate font-medium text-slate-700">${escapeHtml(fullName(a.client))}</span>
        <span aria-hidden="true">·</span>
        <span class="whitespace-nowrap">${formatDate(a.createdAt)}</span>
      </div>
    </li>`;
}

// ---------- Create / edit ----------

function openAvisForm(item = null) {
  const isEdit = item !== null;
  if (!isEdit && (clients.length === 0 || produits.length === 0)) {
    showToast("Il faut au moins un client et un produit pour ajouter un avis.", "error");
    return;
  }

  // In edit mode the client and the produit are shown but not changed.
  const fields = [
    { name: "clientId", label: "Client", type: "select", required: true, disabled: isEdit,
      placeholder: "Choisir un client…", options: clients.map((c) => ({ value: c.id, label: `${fullName(c)} (${c.email})` })) },
    { name: "produitId", label: "Produit", type: "select", required: true, disabled: isEdit,
      placeholder: "Choisir un produit…", options: produits.map((p) => ({ value: p.id, label: p.nom })) },
    { name: "note", label: "Note", type: "select", required: true, full: true, placeholder: "Choisir une note…", options: NOTES },
    { name: "commentaire", label: "Commentaire", type: "textarea", full: true, placeholder: "Qualité, taille, livraison…" },
  ];

  openFormModal({
    title: isEdit ? "Modifier l'avis" : "Nouvel avis",
    fields,
    values: item ?? {},
    submitLabel: isEdit ? "Enregistrer" : "Publier l'avis",
    validate: (values) => validateAvis(values, isEdit),
    send: (data) => (isEdit ? api.patch(`/avis/${item.id}`, data) : api.post("/avis", data)),
    successMessage: isEdit ? "Avis modifié avec succès." : "Avis ajouté avec succès.",
    onSuccess: loadAvis,
    explainError: (error) => {
      if (error.status === 409) return { message: "Ce client a déjà laissé un avis sur ce produit.", details: [] };
      if (error.status === 404 && error.message === "Ressource introuvable") return notFoundError("Cet avis");
      return error; // e.g. "Client 3 introuvable" or "Produit 5 introuvable"
    },
  });
}

// Same rules as routes/avis.js in the backend.
function validateAvis(values, isEdit) {
  const errors = {};
  const note = toWholeNumber(values.note);
  if (!Number.isInteger(note) || note < 1 || note > 5) errors.note = "Choisissez une note de 1 à 5.";
  const commentaire = values.commentaire || null; // empty comment -> null

  if (isEdit) return { data: { note, commentaire }, errors };

  const clientId = toWholeNumber(values.clientId);
  const produitId = toWholeNumber(values.produitId);
  if (!isPositiveInt(clientId)) errors.clientId = "Choisissez un client.";
  if (!isPositiveInt(produitId)) errors.produitId = "Choisissez un produit.";
  return { data: { note, commentaire, clientId, produitId }, errors };
}

// ---------- Delete ----------

function deleteAvis(item) {
  confirmAndDelete({
    title: "Supprimer l'avis",
    messageHtml: `Supprimer l'avis de <strong class="font-medium text-slate-900">${escapeHtml(fullName(item.client))}</strong>
                  sur <strong class="font-medium text-slate-900">${escapeHtml(item.produit?.nom ?? "")}</strong> ?`,
    path: `/avis/${item.id}`,
    successMessage: "Avis supprimé.",
    onSuccess: loadAvis,
  });
}
