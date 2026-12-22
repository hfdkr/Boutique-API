import express from "express";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Create the PostgreSQL adapter and Prisma client for this router.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const router = express.Router();
const MAX_INT = 2147483647;

// Creates an error that the centralized error handler can convert into a response.
function httpError(status, message, details) {
  // Create a standard Error so Express can forward it to errorHandler.
  const error = new Error(message);
  // Store the HTTP status separately for the centralized middleware.
  error.status = status;
  // Keep optional validation details for a detailed 400 response.
  error.details = details;
  return error;
}

// Turns the ":id" URL parameter into a valid positive PostgreSQL integer.
function parseId(rawId) {
  // Convert text from the URL into a JavaScript number.
  const id = Number(rawId);
  // Accept only whole numbers inside the PostgreSQL integer range.
  if (!Number.isInteger(id) || id <= 0 || id > MAX_INT) {
    throw httpError(400, "L'id doit être un entier positif");
  }
  // Use the validated integer in the Prisma query.
  return id;
}

// Rejects null, arrays, and any body that is not a JSON object.
function checkBodyIsObject(body) {
  // An object is required because array and primitive bodies are not valid records.
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Le corps de la requête doit être un objet JSON");
  }
}

// Validates a POST or PATCH body and returns only accepted category fields.
function validateCategorie(body, isPartial) {
  // Stop early if the request body does not have the JSON object shape.
  checkBodyIsObject(body);
  // "data" contains only fields that Prisma is allowed to receive.
  const data = {};
  // "errors" collects every validation problem for one response.
  const errors = [];

  // "nom" is required only when creating a category.
  if (body.nom === undefined) {
    // A missing name is allowed during PATCH because PATCH changes fields partially.
    if (!isPartial) errors.push("nom est obligatoire");
  } else if (typeof body.nom !== "string" || body.nom.trim() === "") {
    // Reject empty names and values that are not strings.
    errors.push("nom doit être un texte non vide");
  } else {
    // Store a trimmed name so accidental outer spaces are removed.
    data.nom = body.nom.trim();
  }

  // A null description clears the optional field.
  if (body.description !== undefined) {
    if (body.description === null) {
      // Prisma sets the optional description to NULL.
      data.description = null;
    } else if (typeof body.description !== "string") {
      errors.push("description doit être du texte");
    } else {
      // Trim a text description before saving it.
      data.description = body.description.trim();
    }
  }

  // Return all invalid fields together instead of failing on the first one.
  if (errors.length) throw httpError(400, "Données invalides", errors);
  // Reject PATCH requests that contain no fields capable of changing the row.
  if (isPartial && Object.keys(data).length === 0) {
    throw httpError(400, "Aucun champ à modifier", ["Champs acceptés : nom, description"]);
  }
  return data;
}

// GET /categories : all categories
router.get("/", async (req, res) => {
  res.status(200).json(await prisma.categorie.findMany({ orderBy: { id: "asc" } }));
});

// GET /categories/:id : one category with its products
router.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const categorie = await prisma.categorie.findUnique({
    where: { id },
    include: { produits: true },
  });
  if (!categorie) throw httpError(404, `Categorie ${id} introuvable`);
  res.status(200).json(categorie);
});

// POST /categories : create a category
router.post("/", async (req, res) => {
  const data = validateCategorie(req.body, false);
  res.status(201).json(await prisma.categorie.create({ data }));
});

// PATCH /categories/:id : update one or more category fields
router.patch("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const data = validateCategorie(req.body, true);
  res.status(200).json(await prisma.categorie.update({ where: { id }, data }));
});

// DELETE /categories/:id : delete a category
router.delete("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const categorie = await prisma.categorie.delete({ where: { id } });
  res.status(200).json({ message: `Categorie ${id} supprimée`, categorie });
});

export default router;