import express from "express";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Create the PostgreSQL adapter and Prisma client for this router.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const router = express.Router();
const MAX_INT = 2147483647;
const PRICE_REGEX = /^\d{1,8}(\.\d{1,2})?$/;

// Creates an error that the centralized error handler can convert into a response.
function httpError(status, message, details) {
  // Create a standard Error so Express can forward it to errorHandler.
  const error = new Error(message);
  // Attach the status that the centralized middleware should use.
  error.status = status;
  // Attach optional field details such as the list of validation errors.
  error.details = details;
  return error;
}

// Turns the ":id" URL parameter into a valid positive PostgreSQL integer.
function parseId(rawId) {
  // Convert the route parameter into a number.
  const id = Number(rawId);
  // Reject text, fractions, zero, negative values, and overflow.
  if (!Number.isInteger(id) || id <= 0 || id > MAX_INT) {
    throw httpError(400, "L'id doit être un entier positif");
  }
  // Return an id safely usable by Prisma.
  return id;
}

// Rejects null, arrays, and any body that is not a JSON object.
function checkBodyIsObject(body) {
  // Product data must be represented as a JSON object.
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Le corps de la requête doit être un objet JSON");
  }
}

// Returns true only for positive PostgreSQL integer identifiers.
function isPositiveInt(value) {
  // Number.isInteger excludes decimals and NaN.
  return Number.isInteger(value) && value > 0 && value <= MAX_INT;
}

// Validates a POST or PATCH body and converts valid values to Prisma data.
function validateProduit(body, isPartial) {
  // Verify the body before reading any fields.
  checkBodyIsObject(body);
  // The data object will contain only known Prisma fields.
  const data = {};
  // The errors array allows several invalid fields to be reported together.
  const errors = [];

  // "nom" is required for creation but optional for partial updates.
  if (body.nom === undefined) {
    // POST requires a name, while PATCH may omit it.
    if (!isPartial) errors.push("nom est obligatoire");
  } else if (typeof body.nom !== "string" || body.nom.trim() === "") {
    errors.push("nom doit être un texte non vide");
  } else {
    // Remove leading and trailing spaces before saving.
    data.nom = body.nom.trim();
  }

  // A null description clears the optional field.
  if (body.description !== undefined) {
    if (body.description === null) {
      // Null explicitly clears the optional description.
      data.description = null;
    } else if (typeof body.description !== "string") {
      errors.push("description doit être du texte");
    } else {
      data.description = body.description.trim();
    }
  }

  // Keep the price positive and limited to two decimal places.
  if (body.prix === undefined) {
    if (!isPartial) errors.push("prix est obligatoire");
  } else if (
    // Accept numbers or numeric text, but reject other data types.
    (typeof body.prix !== "number" && typeof body.prix !== "string") ||
    // Require at most eight digits and at most two decimal places.
    !PRICE_REGEX.test(String(body.prix)) ||
    // Reject zero and negative prices.
    Number(body.prix) <= 0
  ) {
    errors.push("prix doit être un prix positif avec au maximum 2 décimales");
  } else {
    // Prisma's Decimal field receives the value as a string.
    data.prix = String(body.prix);
  }

  // Stock can be zero, but it cannot be negative or fractional.
  if (body.stock !== undefined) {
    if (!Number.isInteger(body.stock) || body.stock < 0 || body.stock > MAX_INT) {
      errors.push("stock doit être un entier positif ou nul");
    } else {
      // Zero is a valid stock level.
      data.stock = body.stock;
    }
  }

  // "categorieId" is required for creation and must remain a positive integer.
  if (body.categorieId === undefined) {
    if (!isPartial) errors.push("categorieId est obligatoire");
  } else if (!isPositiveInt(body.categorieId)) {
    errors.push("categorieId doit être un entier positif");
  } else {
    // Keep the category relation identifier for the Prisma create or update.
    data.categorieId = body.categorieId;
  }

  // Report all validation errors collected in the loop.
  if (errors.length) throw httpError(400, "Données invalides", errors);
  // Ensure that PATCH actually changes at least one field.
  if (isPartial && Object.keys(data).length === 0) {
    throw httpError(400, "Aucun champ à modifier");
  }
  return data;
}

// GET /produits : all products with their category
router.get("/", async (req, res) => {
  res.status(200).json(await prisma.produit.findMany({
    orderBy: { id: "asc" },
    include: { categorie: true },
  }));
});

// GET /produits/:id : one product with its category and reviews
router.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const produit = await prisma.produit.findUnique({
    where: { id },
    include: { categorie: true, avis: true },
  });
  if (!produit) throw httpError(404, `Produit ${id} introuvable`);
  res.status(200).json(produit);
});

// POST /produits : create a product for an existing category
router.post("/", async (req, res) => {
  const data = validateProduit(req.body, false);
  const categorie = await prisma.categorie.findUnique({ where: { id: data.categorieId } });
  if (!categorie) throw httpError(404, `Categorie ${data.categorieId} introuvable`);
  res.status(201).json(await prisma.produit.create({ data, include: { categorie: true } }));
});

// PATCH /produits/:id : update fields and verify a changed category exists
router.patch("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const data = validateProduit(req.body, true);
  if (data.categorieId !== undefined) {
    const categorie = await prisma.categorie.findUnique({ where: { id: data.categorieId } });
    if (!categorie) throw httpError(404, `Categorie ${data.categorieId} introuvable`);
  }
  res.status(200).json(await prisma.produit.update({
    where: { id },
    data,
    include: { categorie: true },
  }));
});

// DELETE /produits/:id : delete a product
router.delete("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const produit = await prisma.produit.delete({ where: { id } });
  res.status(200).json({ message: `Produit ${id} supprimé`, produit });
});

export default router;