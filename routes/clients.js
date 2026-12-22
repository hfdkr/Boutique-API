import express from "express";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Prisma 7 connects to PostgreSQL through a driver adapter (the "pg" package).
// DATABASE_URL comes from .env, loaded at the top of server.js.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const router = express.Router();

const REQUIRED_FIELDS = ["nom", "prenom", "email"];
const OPTIONAL_FIELDS = ["telephone", "adresse"];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[0-9+\s().-]{6,20}$/;
const MAX_INT = 2147483647; // largest value of a PostgreSQL "integer" column

// Creates an error that the errorHandler middleware will turn into a response.
function httpError(status, message, details) {
  const error = new Error(message);
  error.status = status;
  error.details = details;
  return error;
}

// Turns the ":id" URL parameter into a positive integer, or throws a 400.
function parseId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0 || id > MAX_INT) {
    throw httpError(400, "L'id doit être un entier positif");
  }
  return id;
}

// Checks one field and returns an error message, or null if it is valid.
function validateField(field, value) {
  const isOptional = OPTIONAL_FIELDS.includes(field);

  if (isOptional && value === null) return null; // null clears an optional field
  if (typeof value !== "string" || value.trim() === "") {
    return `${field} doit être un texte non vide`;
  }
  if (field === "email" && !EMAIL_REGEX.test(value.trim())) {
    return "email n'est pas une adresse email valide";
  }
  if (field === "telephone" && !PHONE_REGEX.test(value.trim())) {
    return "telephone n'est pas un numéro valide";
  }
  return null;
}

// Validates the request body and returns a clean object with only known fields.
// isPartial = true for PATCH: every field becomes optional, but at least one is needed.
function validateClient(body, isPartial) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Le corps de la requête doit être un objet JSON");
  }

  const data = {};
  const errors = [];

  for (const field of [...REQUIRED_FIELDS, ...OPTIONAL_FIELDS]) {
    const value = body[field];

    if (value === undefined) {
      if (!isPartial && REQUIRED_FIELDS.includes(field)) {
        errors.push(`${field} est obligatoire`);
      }
      continue;
    }

    const message = validateField(field, value);
    if (message) {
      errors.push(message);
    } else {
      data[field] = typeof value === "string" ? value.trim() : value;
    }
  }

  if (errors.length > 0) {
    throw httpError(400, "Données invalides", errors);
  }
  if (isPartial && Object.keys(data).length === 0) {
    throw httpError(400, "Aucun champ à modifier", [
      `Champs acceptés : ${[...REQUIRED_FIELDS, ...OPTIONAL_FIELDS].join(", ")}`,
    ]);
  }
  return data;
}

// GET /clients : all clients
router.get("/", async (req, res) => {
  const clients = await prisma.client.findMany({ orderBy: { id: "asc" } });
  res.status(200).json(clients);
});

// GET /clients/:id : one client
router.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const client = await prisma.client.findUnique({ where: { id } });

  if (!client) {
    throw httpError(404, `Client ${id} introuvable`);
  }
  res.status(200).json(client);
});

// POST /clients : create a client
router.post("/", async (req, res) => {
  const data = validateClient(req.body, false);
  const client = await prisma.client.create({ data });
  res.status(201).json(client);
});

// PATCH /clients/:id : update some fields of a client
router.patch("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const data = validateClient(req.body, true);
  const client = await prisma.client.update({ where: { id }, data });
  res.status(200).json(client);
});

// DELETE /clients/:id : delete a client
router.delete("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const client = await prisma.client.delete({ where: { id } });
  res.status(200).json({ message: `Client ${id} supprimé`, client });
});

export default router;
