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
  // Attach the status that determines the HTTP response code.
  error.status = status;
  // Attach optional information that can explain validation failures.
  error.details = details;
  return error;
}

// Turns the ":id" URL parameter into a valid positive PostgreSQL integer.
function parseId(rawId) {
  // Convert the ":id" route parameter from text to a number.
  const id = Number(rawId);
  // Reject invalid, negative, zero, and overflowing identifiers.
  if (!Number.isInteger(id) || id <= 0 || id > MAX_INT) {
    throw httpError(400, "L'id doit être un entier positif");
  }
  // Return a value valid for a Prisma integer primary key.
  return id;
}

// Rejects null, arrays, and any body that is not a JSON object.
function checkBodyIsObject(body) {
  // Review data must be supplied as a JSON object.
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Le corps de la requête doit être un objet JSON");
  }
}

// Returns true only for positive PostgreSQL integer identifiers.
function isPositiveInt(value) {
  // Verify both the integer type and the PostgreSQL integer range.
  return Number.isInteger(value) && value > 0 && value <= MAX_INT;
}

// Validates a POST or PATCH body and returns only accepted review fields.
function validateAvis(body, isPartial) {
  // Reject malformed bodies before reading any review fields.
  checkBodyIsObject(body);
  // "data" will be passed directly to Prisma after validation.
  const data = {};
  // "errors" collects all validation messages for the response.
  const errors = [];

  // Ratings are whole numbers from 1 to 5.
  if (body.note === undefined) {
    // POST requires a rating, but PATCH may omit it.
    if (!isPartial) errors.push("note est obligatoire");
  } else if (!Number.isInteger(body.note) || body.note < 1 || body.note > 5) {
    errors.push("note doit être un entier compris entre 1 et 5");
  } else {
    // Store a valid rating between one and five.
    data.note = body.note;
  }

  // A null comment clears the optional field.
  if (body.commentaire !== undefined) {
    if (body.commentaire === null) {
      // Null clears an existing comment.
      data.commentaire = null;
    } else if (typeof body.commentaire !== "string") {
      errors.push("commentaire doit être du texte");
    } else {
      // Remove unnecessary spaces around the comment.
      data.commentaire = body.commentaire.trim();
    }
  }

  // "clientId" is required for creation and must identify a positive integer.
  if (body.clientId === undefined) {
    if (!isPartial) errors.push("clientId est obligatoire");
  } else if (!isPositiveInt(body.clientId)) {
    errors.push("clientId doit être un entier positif");
  } else {
    // Keep the valid client relation identifier.
    data.clientId = body.clientId;
  }

  // "produitId" is required for creation and must identify a positive integer.
  if (body.produitId === undefined) {
    if (!isPartial) errors.push("produitId est obligatoire");
  } else if (!isPositiveInt(body.produitId)) {
    errors.push("produitId doit être un entier positif");
  } else {
    // Keep the valid product relation identifier.
    data.produitId = body.produitId;
  }

  // Return every validation error collected by the function.
  if (errors.length) throw httpError(400, "Données invalides", errors);
  // Require at least one field for a partial update.
  if (isPartial && Object.keys(data).length === 0) {
    throw httpError(400, "Aucun champ à modifier");
  }
  return data;
}

// GET /avis : all reviews with their client and product
router.get("/", async (req, res) => {
  res.status(200).json(await prisma.avis.findMany({
    orderBy: { id: "asc" },
    include: { client: true, produit: true },
  }));
});

// GET /avis/:id : one review with its client and product
router.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const avis = await prisma.avis.findUnique({
    where: { id },
    include: { client: true, produit: true },
  });
  if (!avis) throw httpError(404, `Avis ${id} introuvable`);
  res.status(200).json(avis);
});

// POST /avis : create a review for an existing client and product
router.post("/", async (req, res) => {
  const data = validateAvis(req.body, false);
  const client = await prisma.client.findUnique({ where: { id: data.clientId } });
  if (!client) throw httpError(404, `Client ${data.clientId} introuvable`);
  const produit = await prisma.produit.findUnique({ where: { id: data.produitId } });
  if (!produit) throw httpError(404, `Produit ${data.produitId} introuvable`);
  res.status(201).json(await prisma.avis.create({
    data,
    include: { client: true, produit: true },
  }));
});

// PATCH /avis/:id : update fields and verify changed relations exist
router.patch("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const data = validateAvis(req.body, true);
  if (data.clientId !== undefined) {
    const client = await prisma.client.findUnique({ where: { id: data.clientId } });
    if (!client) throw httpError(404, `Client ${data.clientId} introuvable`);
  }
  if (data.produitId !== undefined) {
    const produit = await prisma.produit.findUnique({ where: { id: data.produitId } });
    if (!produit) throw httpError(404, `Produit ${data.produitId} introuvable`);
  }
  res.status(200).json(await prisma.avis.update({
    where: { id },
    data,
    include: { client: true, produit: true },
  }));
});

// DELETE /avis/:id : delete a review
router.delete("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const avis = await prisma.avis.delete({ where: { id } });
  res.status(200).json({ message: `Avis ${id} supprimé`, avis });
});

export default router;