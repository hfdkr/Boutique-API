// Reusable interface pieces: icons, notifications, modal, confirmation,
// and the loading / empty / error states shown while data loads.
import { escapeHtml } from "./format.js";

// Lucide replaces every <i data-lucide="name"> with an SVG icon.
// Call it after inserting new HTML that contains icons.
export function refreshIcons() {
  window.lucide?.createIcons();
}

// ---------- Notifications (toasts) ----------

const TOAST_DURATION_MS = 4000;

function toastContainer() {
  let container = document.getElementById("toasts");
  if (!container) {
    container = document.createElement("div");
    container.id = "toasts";
    container.className = "fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0";
    container.setAttribute("aria-live", "polite");
    document.body.append(container);
  }
  return container;
}

// Shows a small message in the bottom-right corner for a few seconds.
// type: "success" or "error"
export function showToast(message, type = "success") {
  const isError = type === "error";
  const toast = document.createElement("div");
  toast.className =
    "flex items-start gap-3 rounded-lg border bg-white p-4 text-sm shadow-lg transition-opacity duration-300 " +
    (isError ? "border-rose-200" : "border-emerald-200");
  toast.setAttribute("role", isError ? "alert" : "status");
  toast.innerHTML = `
    <i data-lucide="${isError ? "circle-alert" : "circle-check"}"
       class="mt-0.5 size-5 shrink-0 ${isError ? "text-rose-600" : "text-emerald-600"}"></i>
    <p class="flex-1 text-slate-700">${escapeHtml(message)}</p>
    <button type="button" class="text-slate-400 hover:text-slate-600" aria-label="Fermer">
      <i data-lucide="x" class="size-4"></i>
    </button>`;

  const remove = () => {
    toast.classList.add("opacity-0");
    setTimeout(() => toast.remove(), 300);
  };
  toast.querySelector("button").addEventListener("click", remove);
  toastContainer().append(toast);
  refreshIcons();
  setTimeout(remove, TOAST_DURATION_MS);
}

// ---------- Modal ----------

// Opens a dialog window above the page.
// - title: text of the header
// - body: HTML string of the content (already escaped by the caller)
// - size: "md" or "lg"
// - onClose: optional function called once, when the modal closes
// Returns { element, body, close }: body is the scrollable content area. Escape, the X button or a click outside closes it.
export function openModal({ title, body, size = "md", onClose }) {
  const width = size === "lg" ? "max-w-2xl" : "max-w-lg";
  const overlay = document.createElement("div");
  overlay.className = "fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4";
  overlay.innerHTML = `
    <div class="flex max-h-[92vh] w-full ${width} flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
         role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="flex items-center justify-between border-b border-slate-200 px-6 py-4">
        <h2 id="modal-title" class="text-base font-semibold text-slate-900">${escapeHtml(title)}</h2>
        <button type="button" data-close class="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Fermer">
          <i data-lucide="x" class="size-5"></i>
        </button>
      </div>
      <div data-modal-body class="overflow-y-auto">${body}</div>
    </div>`;

  const previousFocus = document.activeElement;
  const onKeyDown = (event) => {
    if (event.key === "Escape") close();
  };
  function close() {
    if (!overlay.isConnected) return; // already closed
    document.removeEventListener("keydown", onKeyDown);
    overlay.remove();
    document.body.classList.remove("overflow-hidden");
    previousFocus?.focus?.();
    onClose?.();
  }

  overlay.addEventListener("click", (event) => {
    if (event.target === overlay || event.target.closest("[data-close]")) close();
  });
  document.addEventListener("keydown", onKeyDown);
  document.body.classList.add("overflow-hidden");
  document.body.append(overlay);
  refreshIcons();
  overlay.querySelector("input, select, textarea, button:not([data-close])")?.focus();

  return { element: overlay, body: overlay.querySelector("[data-modal-body]"), close };
}

// Asks the user to confirm an action. Resolves to true (confirmed) or false.
// message is HTML: escape every API value inside it with escapeHtml().
export function confirmDialog({ title, message, confirmLabel = "Supprimer" }) {
  return new Promise((resolve) => {
    let confirmed = false;
    const { element, close } = openModal({
      title,
      // Any way of closing (Supprimer, Annuler, X, Escape, click outside) ends here.
      onClose: () => resolve(confirmed),
      body: `
        <div class="flex gap-4 px-6 py-5">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-full bg-rose-50">
            <i data-lucide="triangle-alert" class="size-5 text-rose-600"></i>
          </div>
          <p class="text-sm leading-6 text-slate-600">${message}</p>
        </div>
        <div class="flex justify-end gap-3 border-t border-slate-200 px-6 py-4">
          <button type="button" data-close class="${BUTTON.secondary}">Annuler</button>
          <button type="button" data-confirm class="${BUTTON.danger}">${escapeHtml(confirmLabel)}</button>
        </div>`,
    });
    element.querySelector("[data-confirm]").addEventListener("click", () => {
      confirmed = true;
      close();
    });
  });
}

// ---------- Buttons ----------

// Tailwind classes shared by every button, so they all look the same.
export const BUTTON = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60",
  secondary:
    "inline-flex items-center justify-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-inset ring-slate-300 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60",
  danger:
    "inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-60",
  icon:
    "inline-flex size-8 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-700",
};

// Small icon button used in table rows (voir / modifier / supprimer).
// The page listens for clicks on [data-action] and reads data-id.
export function iconButtonHtml({ action, id, icon, label, danger = false }) {
  const hover = danger ? "hover:bg-rose-50 hover:text-rose-600" : "";
  return `
    <button type="button" data-action="${action}" data-id="${escapeHtml(id)}" class="${BUTTON.icon} ${hover}"
            title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">
      <i data-lucide="${icon}" class="size-4"></i>
    </button>`;
}

// ---------- List toolbar ----------

// Search field shown above a list. The page listens to [data-search].
export function searchInputHtml(placeholder) {
  return `
    <label class="relative block w-full sm:max-w-xs">
      <span class="sr-only">${escapeHtml(placeholder)}</span>
      <i data-lucide="search" class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"></i>
      <input type="search" data-search placeholder="${escapeHtml(placeholder)}"
             class="w-full rounded-lg border-0 py-2 pl-9 pr-3 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600">
    </label>`;
}

// Drop-down list used to filter a list. The page listens to [data-filter="name"].
// options: [{ value, label }]; the first choice ("") means "no filter".
export function filterSelectHtml({ name, label, allLabel, options, selected = "" }) {
  return `
    <label class="block w-full sm:w-auto">
      <span class="sr-only">${escapeHtml(label)}</span>
      <select data-filter="${name}"
              class="w-full rounded-lg border-0 py-2 pl-3 pr-8 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-inset focus:ring-indigo-600 sm:w-auto">
        <option value="">${escapeHtml(allLabel)}</option>
        ${options.map((o) => `<option value="${escapeHtml(o.value)}" ${String(o.value) === String(selected) ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
      </select>
    </label>`;
}

// Disables a button and shows a spinner while a request is running.
export function setButtonLoading(button, isLoading, loadingText = "Enregistrement…") {
  button.setAttribute("aria-busy", isLoading ? "true" : "false");
  if (isLoading) {
    button.dataset.originalHtml = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<i data-lucide="loader-circle" class="size-4 animate-spin"></i>${escapeHtml(loadingText)}`;
    refreshIcons();
  } else {
    button.disabled = false;
    button.innerHTML = button.dataset.originalHtml ?? button.innerHTML;
    refreshIcons();
  }
}

// ---------- Loading / empty / error states ----------

export function loadingState(text = "Chargement…") {
  return `
    <div class="flex flex-col items-center justify-center gap-3 px-6 py-16 text-sm text-slate-500" role="status">
      <i data-lucide="loader-circle" class="size-6 animate-spin text-indigo-600"></i>
      ${escapeHtml(text)}
    </div>`;
}

export function emptyState({ icon = "inbox", title, message = "", action = "" }) {
  return `
    <div class="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div class="mb-4 flex size-12 items-center justify-center rounded-full bg-slate-100">
        <i data-lucide="${icon}" class="size-6 text-slate-400"></i>
      </div>
      <h3 class="text-sm font-semibold text-slate-900">${escapeHtml(title)}</h3>
      ${message ? `<p class="mt-1 max-w-sm text-sm text-slate-500">${escapeHtml(message)}</p>` : ""}
      ${action ? `<div class="mt-5">${action}</div>` : ""}
    </div>`;
}

// Shows an error inside `container`, with a "Réessayer" button that calls onRetry.
export function renderError(container, error, onRetry) {
  container.innerHTML = `
    <div class="flex flex-col items-center justify-center px-6 py-16 text-center" role="alert">
      <div class="mb-4 flex size-12 items-center justify-center rounded-full bg-rose-50">
        <i data-lucide="cloud-off" class="size-6 text-rose-600"></i>
      </div>
      <h3 class="text-sm font-semibold text-slate-900">Impossible de charger les données</h3>
      <p class="mt-1 max-w-md text-sm text-slate-500">${escapeHtml(error.message)}</p>
      ${onRetry ? `<button type="button" data-retry class="${BUTTON.secondary} mt-5"><i data-lucide="refresh-cw" class="size-4"></i>Réessayer</button>` : ""}
    </div>`;
  container.querySelector("[data-retry]")?.addEventListener("click", onRetry);
  refreshIcons();
}

// HTML block showing an API error inside a form (message + list of details).
export function formErrorHtml(error) {
  const details = error.details?.length
    ? `<ul class="mt-2 list-disc space-y-1 pl-5">${error.details.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul>`
    : "";
  return `
    <div class="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert">
      <p class="font-medium">${escapeHtml(error.message)}</p>
      ${details}
    </div>`;
}
