// Helpers shared by every page that creates, edits or deletes records:
// - drawing form fields and reading their values
// - the same validation rules as the API (prices, whole numbers)
// - one "form in a modal" flow and one "confirm then delete" flow
import { api } from "./api.js";
import { escapeHtml } from "./format.js";
import {
  BUTTON, openModal, confirmDialog, showToast, setButtonLoading, formErrorHtml, refreshIcons,
} from "./ui.js";

// ---------- Validation rules (same as the backend) ----------

// Largest value of a PostgreSQL "integer" column (ids, quantities, stock).
export const MAX_INT = 2147483647;

// Price with at most 8 digits before the point and 2 after: Decimal(10, 2) in Prisma.
const PRICE_REGEX = /^\d{1,8}(\.\d{1,2})?$/;

// "12" -> 12, "1.5" or "abc" -> NaN. Used for number inputs (their value is text).
export function toWholeNumber(text) {
  return /^-?\d+$/.test(String(text).trim()) ? Number(text) : NaN;
}

export function isPositiveInt(value) {
  return Number.isInteger(value) && value > 0 && value <= MAX_INT;
}

// French users often type "19,99": accept the comma and send "19.99".
export function normalizePrice(text) {
  return String(text).trim().replace(",", ".");
}

export function isValidPrice(text) {
  return PRICE_REGEX.test(text) && Number(text) > 0;
}

// ---------- Form fields ----------

const INPUT_CLASSES =
  "mt-1.5 block w-full rounded-lg border-0 px-3 py-2 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 " +
  "placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600 " +
  "aria-[invalid=true]:ring-rose-500 disabled:bg-slate-50 disabled:text-slate-500";

// Draws one labelled field. A field is described by an object:
// { name, label, type ("text" | "email" | "tel" | "number" | "select" | "textarea"),
//   required, options (for select: [{ value, label }]), placeholder, hint,
//   autocomplete, inputmode, min, max, full (takes the whole row), disabled }
export function fieldHtml(field, value = "") {
  const id = `field-${field.name}`;
  const attributes = [
    `id="${id}"`, `name="${field.name}"`, `aria-describedby="error-${field.name}"`,
    field.required ? "required" : "", field.disabled ? "disabled" : "",
  ].join(" ");

  let control;
  if (field.type === "select") {
    const options = field.options
      .map((o) => `<option value="${escapeHtml(o.value)}" ${String(o.value) === String(value) ? "selected" : ""}>${escapeHtml(o.label)}</option>`)
      .join("");
    control = `<select ${attributes} class="${INPUT_CLASSES}">
                 <option value="">${escapeHtml(field.placeholder ?? "Choisir…")}</option>${options}
               </select>`;
  } else if (field.type === "textarea") {
    control = `<textarea ${attributes} rows="3" placeholder="${escapeHtml(field.placeholder ?? "")}"
                         class="${INPUT_CLASSES}">${escapeHtml(value)}</textarea>`;
  } else {
    const extra = [
      field.autocomplete ? `autocomplete="${field.autocomplete}"` : 'autocomplete="off"',
      field.inputmode ? `inputmode="${field.inputmode}"` : "",
      field.min !== undefined ? `min="${field.min}"` : "",
      field.max !== undefined ? `max="${field.max}"` : "",
    ].join(" ");
    control = `<input ${attributes} ${extra} type="${field.type ?? "text"}" value="${escapeHtml(value)}"
                      placeholder="${escapeHtml(field.placeholder ?? "")}" class="${INPUT_CLASSES}">`;
  }

  const badge = field.required
    ? ' <span class="text-rose-600">*</span>'
    : ' <span class="font-normal text-slate-400">(facultatif)</span>';
  return `
    <div class="${field.full ? "sm:col-span-2" : ""}">
      <label for="${id}" class="block text-sm font-medium text-slate-700">${escapeHtml(field.label)}${field.disabled ? "" : badge}</label>
      ${control}
      ${field.hint ? `<p class="mt-1 text-xs text-slate-500">${escapeHtml(field.hint)}</p>` : ""}
      <p id="error-${field.name}" class="mt-1 hidden text-xs text-rose-600"></p>
    </div>`;
}

// Returns { name: "trimmed text" } for every field of the form.
function readForm(form, fields) {
  return Object.fromEntries(fields.map((f) => [f.name, form.elements[f.name].value.trim()]));
}

// Shows (or clears, when error is null) the message under one field
// and outlines the field in red while it is invalid.
export function showFieldError(form, name, error) {
  form.elements[name].setAttribute("aria-invalid", error ? "true" : "false");
  const message = form.querySelector(`#error-${name}`);
  message.textContent = error ?? "";
  message.classList.toggle("hidden", !error);
}

// Shows the message of each invalid field under it, and focuses the first one.
function showFieldErrors(form, fields, errors) {
  for (const field of fields) showFieldError(form, field.name, errors[field.name]);
  form.querySelector('[aria-invalid="true"]')?.focus();
}

// ---------- Create / edit: a form in a modal ----------

// Opens a modal with a form and handles the whole submit flow:
// 1. validate(values) -> { data, errors }   (errors: { fieldName: "message" })
// 2. if no error: send(data) calls the API
// 3. on success only: close, show successMessage, call onSuccess()
// 4. on API error: keep the modal open and show the message (explainError can rewrite it)
// - values: initial values ({ name: value }), e.g. the record being edited
// - intro: optional HTML shown above the fields
export function openFormModal({
  title, fields, values = {}, submitLabel, intro = "",
  validate, send, successMessage, onSuccess, explainError = (e) => e,
}) {
  const { element, close } = openModal({
    title,
    body: `
      <form novalidate class="space-y-5 px-6 py-5">
        ${intro}
        <div data-form-error></div>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          ${fields.map((f) => fieldHtml(f, values[f.name] ?? "")).join("")}
        </div>
        <div class="flex justify-end gap-3 border-t border-slate-200 pt-5">
          <button type="button" data-close class="${BUTTON.secondary}">Annuler</button>
          <button type="submit" class="${BUTTON.primary}">
            <i data-lucide="check" class="size-4"></i>${escapeHtml(submitLabel)}
          </button>
        </div>
      </form>`,
  });

  const form = element.querySelector("form");
  const errorBox = form.querySelector("[data-form-error]");

  form.addEventListener("submit", async (event) => {
    event.preventDefault(); // stop the browser from reloading the page
    errorBox.innerHTML = "";
    const { data, errors } = validate(readForm(form, fields));
    showFieldErrors(form, fields, errors);
    if (Object.keys(errors).length > 0) return; // nothing is sent

    const submit = form.querySelector('[type="submit"]');
    setButtonLoading(submit, true);
    try {
      await send(data);
      // Only reached when the API answered with success (2xx).
      close();
      showToast(successMessage);
      onSuccess?.();
    } catch (error) {
      setButtonLoading(submit, false);
      errorBox.innerHTML = formErrorHtml(explainError(error));
      refreshIcons();
    }
  });

  return { element, form, close };
}

// ---------- Delete ----------

// Asks for confirmation, then calls DELETE path.
// - messageHtml: confirmation text (escape API values with escapeHtml)
// - conflictMessage: shown when the API answers 409 (record still linked to others)
export async function confirmAndDelete({
  title, messageHtml, path, successMessage, conflictMessage, onSuccess,
}) {
  const confirmed = await confirmDialog({ title, message: messageHtml });
  if (!confirmed) return;

  try {
    await api.delete(path);
    showToast(successMessage);
    onSuccess?.();
  } catch (error) {
    if (error.status === 409 && conflictMessage) {
      showToast(conflictMessage, "error");
    } else if (error.status === 404) {
      showToast("Cet élément n'existe plus : la liste a été rechargée.", "error");
      onSuccess?.();
    } else {
      showToast(error.message, "error");
    }
  }
}

// A simple message for a record deleted by someone else while the form was open.
export function notFoundError(label) {
  return { message: `${label} n'existe plus. Fermez la fenêtre et rechargez la liste.`, details: [] };
}
