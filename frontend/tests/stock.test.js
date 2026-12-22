// Isolated tests for the stock check of a ligne de commande.
// Mock values only: no browser, no API server, no database.
// Run with: node --test frontend/tests/
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { checkQuantite, stockMessage, watchQuantite, QUANTITE_MESSAGES } from "../js/stock.js";

const WARNING_FOR_2 = "Stock insuffisant ! Seulement 2 unités disponibles.";

describe("checkQuantite", () => {
  test("shows the exact French warning when 3 units are asked and only 2 are in stock", () => {
    assert.deepEqual(checkQuantite("3", 2), { quantite: 3, error: WARNING_FOR_2 });
  });

  test("accepts a quantity equal to or below the stock", () => {
    assert.deepEqual(checkQuantite("2", 2), { quantite: 2, error: null });
    assert.deepEqual(checkQuantite("1", 2), { quantite: 1, error: null });
    assert.deepEqual(checkQuantite(" 2 ", 2), { quantite: 2, error: null });
  });

  test("rejects an empty quantity", () => {
    assert.equal(checkQuantite("", 2).error, QUANTITE_MESSAGES.empty);
    assert.equal(checkQuantite("   ", 2).error, QUANTITE_MESSAGES.empty);
  });

  test("rejects zero and negative quantities", () => {
    assert.equal(checkQuantite("0", 2).error, QUANTITE_MESSAGES.tooSmall);
    assert.equal(checkQuantite("-1", 2).error, QUANTITE_MESSAGES.tooSmall);
  });

  test("rejects non-integer quantities", () => {
    for (const value of ["1.5", "2,5", "abc", "1e2", "2x"]) {
      assert.equal(checkQuantite(value, 10).error, QUANTITE_MESSAGES.notInteger, value);
    }
  });

  test("rejects what the browser could not read in a number input", () => {
    assert.equal(checkQuantite("", 2, { badInput: true }).error, QUANTITE_MESSAGES.notInteger);
  });

  test("rejects quantities larger than a PostgreSQL integer", () => {
    assert.equal(checkQuantite("2147483648", null).error, QUANTITE_MESSAGES.tooLarge);
  });

  test("skips the stock check while no produit is chosen", () => {
    assert.equal(checkQuantite("50", null).error, null);
  });

  test("blocks every quantity when the produit is out of stock", () => {
    assert.equal(checkQuantite("1", 0).error, "Stock insuffisant ! Ce produit est en rupture de stock.");
  });
});

describe("stockMessage", () => {
  test("uses the singular for one unit", () => {
    assert.equal(stockMessage(1), "Stock insuffisant ! Seulement 1 unité disponible.");
  });

  test("uses the plural for several units", () => {
    assert.equal(stockMessage(2), WARNING_FOR_2);
  });
});

// ---------- watchQuantite with a fake form (only what the code touches) ----------

function fakeElement(initial = {}) {
  const attributes = {};
  const listeners = {};
  const classes = new Set(initial.classes ?? []);
  return {
    value: initial.value ?? "",
    disabled: false,
    textContent: "",
    validity: { badInput: false },
    setAttribute: (name, value) => { attributes[name] = String(value); },
    getAttribute: (name) => attributes[name] ?? null,
    addEventListener: (type, listener) => { listeners[type] = listener; },
    dispatch: (type) => listeners[type]?.(),
    classList: {
      toggle: (name, force) => (force ? classes.add(name) : classes.delete(name)),
      contains: (name) => classes.has(name),
    },
  };
}

function fakeForm(quantite = "") {
  const input = fakeElement({ value: quantite });
  const submit = fakeElement();
  const message = fakeElement({ classes: ["hidden"] });
  const form = {
    elements: { quantite: input },
    querySelector: (selector) => ({ '[type="submit"]': submit, "#error-quantite": message })[selector],
  };
  return { form, input, submit, message };
}

function type(input, value) {
  input.value = value;
  input.dispatch("input");
}

const isShown = (message) => !message.classList.contains("hidden");
const isRed = (input) => input.getAttribute("aria-invalid") === "true";

describe("watchQuantite (live check in the form)", () => {
  test("3 typed for a stock of 2: warning shown, input red, button disabled", () => {
    const { form, input, submit, message } = fakeForm();
    watchQuantite(form, { stock: 2 });

    type(input, "3");

    assert.equal(message.textContent, WARNING_FOR_2);
    assert.ok(isShown(message));
    assert.ok(isRed(input));
    assert.equal(submit.disabled, true);
  });

  test("correcting to a valid quantity clears the warning and enables the button", () => {
    const { form, input, submit, message } = fakeForm();
    watchQuantite(form, { stock: 2 });

    type(input, "3");
    type(input, "2");

    assert.equal(message.textContent, "");
    assert.ok(!isShown(message));
    assert.ok(!isRed(input));
    assert.equal(submit.disabled, false);
  });

  test("empty form: button disabled, but no message before the user types", () => {
    const { form, input, submit, message } = fakeForm();
    watchQuantite(form, { stock: 2 });

    assert.equal(submit.disabled, true);
    assert.ok(!isShown(message));
    assert.ok(!isRed(input));
  });

  test("edit form: an existing quantity above the stock is flagged at once", () => {
    const { form, submit, message } = fakeForm("5");
    watchQuantite(form, { stock: 2, showAtOnce: true });

    assert.equal(message.textContent, WARNING_FOR_2);
    assert.equal(submit.disabled, true);
  });

  test("choosing another produit re-checks the typed quantity with its stock", () => {
    const { form, input, submit, message } = fakeForm();
    const check = watchQuantite(form, { stock: 10 });
    type(input, "3");
    assert.equal(submit.disabled, false);

    check.setStock(2); // e.g. fresh stock from GET /produits/:id

    assert.equal(check.stock, 2);
    assert.equal(message.textContent, WARNING_FOR_2);
    assert.equal(submit.disabled, true);
  });

  test("zero, negative, decimal and unreadable values disable the button", () => {
    const { form, input, submit, message } = fakeForm();
    watchQuantite(form, { stock: 10 });

    for (const [value, expected] of [
      ["0", QUANTITE_MESSAGES.tooSmall],
      ["-4", QUANTITE_MESSAGES.tooSmall],
      ["1.5", QUANTITE_MESSAGES.notInteger],
      ["", QUANTITE_MESSAGES.empty],
    ]) {
      type(input, value);
      assert.equal(message.textContent, expected, value);
      assert.equal(submit.disabled, true, value);
    }

    input.validity.badInput = true;
    type(input, "");
    assert.equal(message.textContent, QUANTITE_MESSAGES.notInteger);
  });

  test("does not re-enable the button while a request is being sent", () => {
    const { form, input, submit } = fakeForm();
    watchQuantite(form, { stock: 10 });
    submit.setAttribute("aria-busy", "true");
    submit.disabled = true;

    type(input, "2");

    assert.equal(submit.disabled, true);
  });
});
