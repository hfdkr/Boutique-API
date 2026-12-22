// Clients page: list, search, details, create, edit and delete.
// Endpoints used (see routes/clients.js in the backend):
//   GET /clients, GET /clients/:id, POST /clients, PATCH /clients/:id, DELETE /clients/:id
import { api } from "./api.js";
import { renderLayout, setApiStatus } from "./layout.js";
import {
  BUTTON, openModal, confirmDialog, showToast, setButtonLoading,
  loadingState, emptyState, renderError, formErrorHtml, refreshIcons,
} from "./ui.js";
import {
  escapeHtml, formatDate, formatDateTime, formatMoney, toCents,
  fullName, initials, normalizeText, plural, statutBadge,
} from "./format.js";

// Same rules as the backend (routes/clients.js), checked before sending.
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[0-9+\s().-]{6,20}$/;

// Page state: the clients loaded from the API and the current search.
let clients = [];
let searchTerm = "";

const content = renderLayout({
  active: "clients",
  title: "Clients",
  subtitle: "Gérez les clients de la boutique",
  actions: `<button type="button" data-action="create" class="${BUTTON.primary}">
              <i data-lucide="user-plus" class="size-4"></i><span class="hidden sm:inline">Nouveau client</span>
            </button>`,
});

content.innerHTML = `
  <section class="rounded-xl border border-slate-200 bg-white shadow-sm">
    <div class="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
      <label class="relative block w-full sm:max-w-sm">
        <span class="sr-only">Rechercher un client</span>
        <i data-lucide="search" class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"></i>
        <input type="search" data-search placeholder="Rechercher par nom, email, téléphone…"
               class="w-full rounded-lg border-0 py-2 pl-9 pr-3 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600">
      </label>
      <p data-count class="text-sm text-slate-500"></p>
    </div>
    <div data-list></div>
  </section>`;

const listContainer = content.querySelector("[data-list]");
const countLabel = content.querySelector("[data-count]");

// ---------- Events ----------

// The "Nouveau client" button is in the top bar, outside `content`.
document.querySelector('[data-action="create"]').addEventListener("click", () => openClientForm());

content.querySelector("[data-search]").addEventListener("input", (event) => {
  searchTerm = event.target.value;
  renderList();
});

// One listener for every button of the table ("event delegation").
listContainer.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const id = Number(button.dataset.id);
  const client = clients.find((c) => c.id === id);
  if (button.dataset.action === "view") openClientDetails(id);
  if (button.dataset.action === "edit" && client) openClientForm(client);
  if (button.dataset.action === "delete" && client) deleteClient(client);
  if (button.dataset.action === "create") openClientForm();
});

loadClients();

// ---------- Loading and display ----------

async function loadClients() {
  listContainer.innerHTML = loadingState("Chargement des clients…");
  countLabel.textContent = "";
  refreshIcons();
  try {
    clients = await api.get("/clients");
    setApiStatus(true);
    renderList();
  } catch (error) {
    setApiStatus(false);
    renderError(listContainer, error, loadClients);
  }
}

function matchesSearch(client) {
  const term = normalizeText(searchTerm);
  if (!term) return true;
  const text = normalizeText([client.nom, client.prenom, client.email, client.telephone, client.adresse].join(" "));
  return text.includes(term);
}

function renderList() {
  const visible = clients.filter(matchesSearch);
  countLabel.textContent = searchTerm
    ? `${visible.length} sur ${plural(clients.length, "client")}`
    : plural(clients.length, "client");

  if (clients.length === 0) {
    listContainer.innerHTML = emptyState({
      icon: "users",
      title: "Aucun client",
      message: "Commencez par ajouter le premier client de la boutique.",
      action: `<button type="button" data-action="create" class="${BUTTON.primary}">
                 <i data-lucide="user-plus" class="size-4"></i>Ajouter un client</button>`,
    });
  } else if (visible.length === 0) {
    listContainer.innerHTML = emptyState({
      icon: "search-x",
      title: "Aucun résultat",
      message: `Aucun client ne correspond à « ${searchTerm} ».`,
    });
  } else {
    listContainer.innerHTML = tableHtml(visible);
  }
  refreshIcons();
}

function tableHtml(list) {
  const rows = list.map((c) => `
    <tr class="hover:bg-slate-50">
      <td class="px-4 py-3">
        <div class="flex items-center gap-3">
          <span class="flex size-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">
            ${escapeHtml(initials(c))}
          </span>
          <div class="min-w-0">
            <p class="truncate font-medium text-slate-900">${escapeHtml(fullName(c))}</p>
            <p class="truncate text-slate-500">${escapeHtml(c.email)}</p>
          </div>
        </div>
      </td>
      <td class="hidden whitespace-nowrap px-4 py-3 text-slate-600 md:table-cell">${escapeHtml(c.telephone) || dash()}</td>
      <td class="hidden max-w-xs truncate px-4 py-3 text-slate-600 lg:table-cell">${escapeHtml(c.adresse) || dash()}</td>
      <td class="hidden whitespace-nowrap px-4 py-3 text-slate-500 sm:table-cell">${formatDate(c.createdAt)}</td>
      <td class="whitespace-nowrap px-4 py-3">
        <div class="flex justify-end gap-1">
          ${actionButton("view", c, "eye", "Voir les détails")}
          ${actionButton("edit", c, "pencil", "Modifier")}
          ${actionButton("delete", c, "trash-2", "Supprimer", "hover:bg-rose-50 hover:text-rose-600")}
        </div>
      </td>
    </tr>`).join("");

  return `
    <div class="overflow-x-auto">
      <table class="min-w-full text-sm">
        <thead class="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" class="px-4 py-3">Client</th>
            <th scope="col" class="hidden px-4 py-3 md:table-cell">Téléphone</th>
            <th scope="col" class="hidden px-4 py-3 lg:table-cell">Adresse</th>
            <th scope="col" class="hidden px-4 py-3 sm:table-cell">Inscrit le</th>
            <th scope="col" class="px-4 py-3 text-right"><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">${rows}</tbody>
      </table>
    </div>`;
}

function actionButton(action, client, icon, label, extraClasses = "") {
  const name = escapeHtml(fullName(client));
  return `
    <button type="button" data-action="${action}" data-id="${client.id}" class="${BUTTON.icon} ${extraClasses}"
            title="${label}" aria-label="${label} : ${name}">
      <i data-lucide="${icon}" class="size-4"></i>
    </button>`;
}

const dash = () => '<span class="text-slate-400">—</span>';

// ---------- Details ----------

// Shows one client with their commandes and avis.
// The API has no "commandes of a client" endpoint, so we load the lists and filter them.
async function openClientDetails(id) {
  const { body } = openModal({ title: "Détails du client", body: loadingState(), size: "lg" });
  try {
    const [client, commandes, avis, lignes] = await Promise.all([
      api.get(`/clients/${id}`),
      api.get("/commandes"),
      api.get("/avis"),
      api.get("/lignesCommande"),
    ]);
    body.innerHTML = detailsHtml(
      client,
      commandes.filter((c) => c.clientId === id),
      avis.filter((a) => a.clientId === id),
      lignes,
    );
  } catch (error) {
    if (error.status === 404) loadClients(); // the client was deleted meanwhile
    renderError(body, error);
  }
  refreshIcons();
}

function detailsHtml(client, commandes, avis, lignes) {
  const totalOf = (commandeId) =>
    lignes.filter((l) => l.commandeId === commandeId)
      .reduce((sum, l) => sum + toCents(l.prixUnitaire) * l.quantite, 0);

  const commandesList = commandes.length
    ? `<ul class="divide-y divide-slate-100">${commandes.map((c) => `
        <li class="flex items-center justify-between gap-3 py-2.5 text-sm">
          <div>
            <p class="font-medium text-slate-900">Commande #${escapeHtml(c.id)}</p>
            <p class="text-xs text-slate-500">${formatDate(c.dateCommande)}</p>
          </div>
          <div class="flex items-center gap-3">
            ${statutBadge(c.statut)}
            <span class="font-medium text-slate-900">${formatMoney(totalOf(c.id))}</span>
          </div>
        </li>`).join("")}</ul>`
    : `<p class="py-3 text-sm text-slate-500">Ce client n'a encore passé aucune commande.</p>`;

  const avisList = avis.length
    ? `<ul class="divide-y divide-slate-100">${avis.map((a) => `
        <li class="py-2.5 text-sm">
          <div class="flex items-center justify-between gap-3">
            <p class="font-medium text-slate-900">${escapeHtml(a.produit?.nom ?? `Produit #${a.produitId}`)}</p>
            <span class="text-amber-500" aria-label="${a.note} sur 5">${"★".repeat(a.note)}<span class="text-slate-300">${"★".repeat(5 - a.note)}</span></span>
          </div>
          ${a.commentaire ? `<p class="mt-1 text-slate-600">${escapeHtml(a.commentaire)}</p>` : ""}
        </li>`).join("")}</ul>`
    : `<p class="py-3 text-sm text-slate-500">Ce client n'a laissé aucun avis.</p>`;

  return `
    <div class="flex items-center gap-4 border-b border-slate-200 px-6 py-5">
      <span class="flex size-14 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-lg font-semibold text-indigo-700">
        ${escapeHtml(initials(client))}
      </span>
      <div class="min-w-0">
        <p class="truncate text-lg font-semibold text-slate-900">${escapeHtml(fullName(client))}</p>
        <p class="text-sm text-slate-500">Client n° ${escapeHtml(client.id)}</p>
      </div>
    </div>
    <dl class="grid grid-cols-1 gap-4 border-b border-slate-200 px-6 py-5 text-sm sm:grid-cols-2">
      ${detailItem("mail", "Email", escapeHtml(client.email))}
      ${detailItem("phone", "Téléphone", escapeHtml(client.telephone) || dash())}
      ${detailItem("map-pin", "Adresse", escapeHtml(client.adresse) || dash())}
      ${detailItem("calendar", "Inscrit le", formatDateTime(client.createdAt))}
    </dl>
    <div class="grid grid-cols-1 gap-6 px-6 py-5 md:grid-cols-2">
      <section>
        <h3 class="text-xs font-semibold uppercase tracking-wide text-slate-500">Commandes (${commandes.length})</h3>
        ${commandesList}
      </section>
      <section>
        <h3 class="text-xs font-semibold uppercase tracking-wide text-slate-500">Avis (${avis.length})</h3>
        ${avisList}
      </section>
    </div>`;
}

function detailItem(icon, label, valueHtml) {
  return `
    <div class="flex gap-3">
      <i data-lucide="${icon}" class="mt-0.5 size-4 shrink-0 text-slate-400"></i>
      <div class="min-w-0">
        <dt class="text-xs text-slate-500">${label}</dt>
        <dd class="mt-0.5 break-words text-slate-900">${valueHtml}</dd>
      </div>
    </div>`;
}

// ---------- Create / edit ----------

const FIELDS = [
  { name: "prenom", label: "Prénom", required: true, autocomplete: "given-name" },
  { name: "nom", label: "Nom", required: true, autocomplete: "family-name" },
  { name: "email", label: "Email", required: true, type: "email", autocomplete: "email", full: true },
  { name: "telephone", label: "Téléphone", type: "tel", autocomplete: "tel", placeholder: "+212 6 12 34 56 78" },
  { name: "adresse", label: "Adresse", autocomplete: "street-address", placeholder: "12 rue des Fleurs, Casablanca" },
];

// Opens the form. Without a client: create. With a client: edit.
function openClientForm(client = null) {
  const isEdit = client !== null;
  const { element, close } = openModal({
    title: isEdit ? `Modifier ${fullName(client)}` : "Nouveau client",
    body: `
      <form novalidate class="space-y-5 px-6 py-5">
        <div data-form-error></div>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          ${FIELDS.map((field) => fieldHtml(field, client?.[field.name] ?? "")).join("")}
        </div>
        <div class="flex justify-end gap-3 border-t border-slate-200 pt-5">
          <button type="button" data-close class="${BUTTON.secondary}">Annuler</button>
          <button type="submit" class="${BUTTON.primary}">
            <i data-lucide="check" class="size-4"></i>${isEdit ? "Enregistrer" : "Ajouter le client"}
          </button>
        </div>
      </form>`,
  });

  const form = element.querySelector("form");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const { data, errors } = validateForm(form);
    showFieldErrors(form, errors);
    form.querySelector("[data-form-error]").innerHTML = "";
    if (Object.keys(errors).length > 0) return;

    const submit = form.querySelector('[type="submit"]');
    setButtonLoading(submit, true);
    try {
      if (isEdit) {
        await api.patch(`/clients/${client.id}`, data);
      } else {
        await api.post("/clients", data);
      }
      // Only reached when the API answered with success (2xx).
      close();
      showToast(isEdit ? "Client modifié avec succès." : "Client ajouté avec succès.");
      loadClients();
    } catch (error) {
      setButtonLoading(submit, false);
      form.querySelector("[data-form-error]").innerHTML = formErrorHtml(explainClientError(error));
    }
  });
}

function fieldHtml(field, value) {
  return `
    <div class="${field.full ? "sm:col-span-2" : ""}">
      <label for="field-${field.name}" class="block text-sm font-medium text-slate-700">
        ${field.label}${field.required ? ' <span class="text-rose-600">*</span>' : ' <span class="font-normal text-slate-400">(facultatif)</span>'}
      </label>
      <input id="field-${field.name}" name="${field.name}" type="${field.type ?? "text"}"
             value="${escapeHtml(value)}" autocomplete="${field.autocomplete}"
             placeholder="${escapeHtml(field.placeholder ?? "")}" ${field.required ? "required" : ""}
             aria-describedby="error-${field.name}"
             class="mt-1.5 block w-full rounded-lg border-0 px-3 py-2 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600 aria-[invalid=true]:ring-rose-500">
      <p id="error-${field.name}" class="mt-1 hidden text-xs text-rose-600"></p>
    </div>`;
}

// Reads the form and checks it. Returns the data to send and the errors per field.
function validateForm(form) {
  const values = Object.fromEntries(
    FIELDS.map((f) => [f.name, form.elements[f.name].value.trim()]),
  );
  const errors = {};
  if (!values.prenom) errors.prenom = "Le prénom est obligatoire.";
  if (!values.nom) errors.nom = "Le nom est obligatoire.";
  if (!values.email) errors.email = "L'email est obligatoire.";
  else if (!EMAIL_REGEX.test(values.email)) errors.email = "Adresse email invalide.";
  if (values.telephone && !PHONE_REGEX.test(values.telephone)) {
    errors.telephone = "6 à 20 caractères : chiffres, espaces et + - . ( ).";
  }

  // An empty optional field is sent as null: the API then clears it.
  const data = {
    nom: values.nom,
    prenom: values.prenom,
    email: values.email,
    telephone: values.telephone || null,
    adresse: values.adresse || null,
  };
  return { data, errors };
}

function showFieldErrors(form, errors) {
  for (const field of FIELDS) {
    const input = form.elements[field.name];
    const message = form.querySelector(`#error-${field.name}`);
    const error = errors[field.name];
    input.setAttribute("aria-invalid", error ? "true" : "false");
    message.textContent = error ?? "";
    message.classList.toggle("hidden", !error);
  }
  form.querySelector('[aria-invalid="true"]')?.focus();
}

// Replaces the API's generic 409 message with one that makes sense here.
function explainClientError(error) {
  if (error.status === 409) {
    return { message: "Cette adresse email est déjà utilisée par un autre client.", details: [] };
  }
  if (error.status === 404) {
    return { message: "Ce client n'existe plus. Fermez la fenêtre et rechargez la liste.", details: [] };
  }
  return error;
}

// ---------- Delete ----------

async function deleteClient(client) {
  const confirmed = await confirmDialog({
    title: "Supprimer le client",
    message: `Voulez-vous vraiment supprimer <strong class="font-medium text-slate-900">${escapeHtml(fullName(client))}</strong> ?
              Cette action est définitive.`,
  });
  if (!confirmed) return;

  try {
    await api.delete(`/clients/${client.id}`);
    showToast("Client supprimé.");
    loadClients();
  } catch (error) {
    if (error.status === 409) {
      showToast("Suppression impossible : ce client a encore des commandes ou des avis.", "error");
    } else if (error.status === 404) {
      showToast("Ce client avait déjà été supprimé.", "error");
      loadClients();
    } else {
      showToast(error.message, "error");
    }
  }
}
