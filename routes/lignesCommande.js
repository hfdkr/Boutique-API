import express from "express";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Prisma 7 connects to PostgreSQL through a driver adapter (the "pg" package).
// DATABASE_URL comes from .env, loaded at the top of server.js.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const router = express.Router();

const MAX_INT = 2147483647; // largest value of a PostgreSQL "integer" column
// Price with at most 8 digits before the point and 2 after (matches Decimal(10, 2)).
const PRICE_REGEX = /^\d{1,8}(\.\d{1,2})?$/;

// Creates an error that the errorHandler middleware will turn into a response.
function httpError(status, message, details) {
  const error = new Error(message);
  error.status = status;
  error.details = details;
  return error;
}

// True if value is a whole number between 1 and MAX_INT.
function isPositiveInt(value) {
  return Number.isInteger(value) && value > 0 && value <= MAX_INT;
}

// Turns the ":id" URL parameter into a positive integer, or throws a 400.
function parseId(rawId) {
  const id = Number(rawId);
  if (!isPositiveInt(id)) {
    throw httpError(400, "L'id doit être un entier positif");
  }
  return id;
}

// Throws a 400 if the body is not a JSON object.
function checkBodyIsObject(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Le corps de la requête doit être un objet JSON");
  }
}

// Accepts 19.99 or "19.99" (Prisma returns Decimal values as text). Must be > 0.
function isValidPrice(value) {
  if (typeof value !== "number" && typeof value !== "string") return false;
  return PRICE_REGEX.test(String(value)) && Number(value) > 0;
}

// Checks one field and returns an error message, or null if it is valid.
function validateField(field, value) {
  if (field === "prixUnitaire") {
    return isValidPrice(value)
      ? null
      : "prixUnitaire doit être un prix positif avec au maximum 2 décimales";
  }
  return isPositiveInt(value) ? null : `${field} doit être un entier positif`;
}

// Checks a list of fields; returns the clean data or throws a 400 with all errors.
function validateFields(body, fields, isPartial) {
  checkBodyIsObject(body);
  const data = {};
  const errors = [];

  for (const field of fields) {
    const value = body[field];

    if (value === undefined) {
      if (!isPartial) errors.push(`${field} est obligatoire`);
      continue;
    }

    const message = validateField(field, value);
    if (message) {
      errors.push(message);
    } else {
      data[field] = field === "prixUnitaire" ? String(value) : value;
    }
  }

  if (errors.length > 0) {
    throw httpError(400, "Données invalides", errors);
  }
  if (isPartial && Object.keys(data).length === 0) {
    throw httpError(400, "Aucun champ à modifier", [`Champs acceptés : ${fields.join(", ")}`]);
  }
  return data;
}

// GET /lignesCommande : all lignes
router.get("/", async (req, res) => {
  const lignes = await prisma.ligneCommande.findMany({ orderBy: { id: "asc" } });
  res.status(200).json(lignes);
});

// GET /lignesCommande/:id : one ligne
router.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const ligne = await prisma.ligneCommande.findUnique({ where: { id } });

  if (!ligne) {
    throw httpError(404, `Ligne de commande ${id} introuvable`);
  }
  res.status(200).json(ligne);
});

// POST /lignesCommande : add a produit to an existing commande
router.post("/", async (req, res) => {
  const fields = ["commandeId", "produitId", "quantite", "prixUnitaire"];
  const data = validateFields(req.body, fields, false);

  const commande = await prisma.commande.findUnique({ where: { id: data.commandeId } });
  if (!commande) {
    throw httpError(404, `Commande ${data.commandeId} introuvable`);
  }

  const produit = await prisma.produit.findUnique({ where: { id: data.produitId } });
  if (!produit) {
    throw httpError(404, `Produit ${data.produitId} introuvable`);
  }

  // A produit already in this commande gives a 409 (unique commandeId + produitId).
  const ligne = await prisma.ligneCommande.create({ data });
  res.status(201).json(ligne);
});

// PATCH /lignesCommande/:id : change quantite and/or prixUnitaire
router.patch("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const data = validateFields(req.body, ["quantite", "prixUnitaire"], true);
  const ligne = await prisma.ligneCommande.update({ where: { id }, data });
  res.status(200).json(ligne);
});

// DELETE /lignesCommande/:id : remove a ligne from its commande
router.delete("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const ligne = await prisma.ligneCommande.delete({ where: { id } });
  res.status(200).json({ message: `Ligne de commande ${id} supprimée`, ligne });
});

export default router;
