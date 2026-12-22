// Quantity rules for a ligne de commande, checked against the produit's stock.
// No API calls here (the page gives the stock), so the rules can be tested on their own
// (see frontend/tests/stock.test.js).
import { toWholeNumber, MAX_INT, showFieldError } from "./crud.js";

export const QUANTITE_MESSAGES = {
  empty: "La quantité est obligatoire.",
  notInteger: "La quantité doit être un nombre entier (ex. 2).",
  tooSmall: "La quantité doit être d'au moins 1.",
  tooLarge: "La quantité est trop grande.",
};

// "Stock insuffisant ! Seulement 2 unités disponibles."
export function stockMessage(stock) {
  if (stock <= 0) return "Stock insuffisant ! Ce produit est en rupture de stock.";
  const units = stock > 1 ? "unités disponibles" : "unité disponible";
  return `Stock insuffisant ! Seulement ${stock} ${units}.`;
}

/**
 * Checks the quantity typed by the user.
 * @param {string} rawValue  text of the quantity input
 * @param {number|null} stock  available units of the chosen produit, or null when no produit is chosen
 * @param {{ badInput?: boolean }} [options]  badInput: the browser could not read the number (e.g. "1-")
 * @returns {{ quantite: number, error: string|null }}
 */
export function checkQuantite(rawValue, stock, { badInput = false } = {}) {
  const text = String(rawValue ?? "").trim();
  if (badInput) return { quantite: NaN, error: QUANTITE_MESSAGES.notInteger };
  if (text === "") return { quantite: NaN, error: QUANTITE_MESSAGES.empty };

  const quantite = toWholeNumber(text);
  if (!Number.isInteger(quantite)) return { quantite, error: QUANTITE_MESSAGES.notInteger };
  if (quantite < 1) return { quantite, error: QUANTITE_MESSAGES.tooSmall };
  if (quantite > MAX_INT) return { quantite, error: QUANTITE_MESSAGES.tooLarge };

  if (Number.isInteger(stock) && quantite > stock) return { quantite, error: stockMessage(stock) };
  return { quantite, error: null };
}

/**
 * Checks the quantity field while the user types:
 * warning under the field, red outline, and the submit button disabled while invalid.
 * @param {HTMLFormElement} form  form with a "quantite" input and a submit button
 * @param {{ stock?: number|null, showAtOnce?: boolean }} [options]
 *   stock: units available for the chosen produit (null: no produit chosen yet)
 *   showAtOnce: show the message before the user types (edit forms)
 * @returns {{ readonly stock: number|null, setStock: (value: number|null) => void }}
 */
export function watchQuantite(form, { stock = null, showAtOnce = false } = {}) {
  const input = form.elements.quantite;
  const submit = form.querySelector('[type="submit"]');
  let current = stock;
  let showMessage = showAtOnce; // no message before the user has typed a quantity

  const update = () => {
    const { error } = checkQuantite(input.value, current, { badInput: input.validity.badInput });
    // While a request is running the button stays disabled (see setButtonLoading).
    if (submit.getAttribute("aria-busy") !== "true") submit.disabled = error !== null;
    if (showMessage) showFieldError(form, "quantite", error);
  };

  input.addEventListener("input", () => {
    showMessage = true;
    update();
  });
  update();

  return {
    get stock() { return current; },
    setStock(value) {
      current = Number.isInteger(value) ? value : null;
      update();
    },
  };
}
