import express from "express";
import { PrismaClient, Prisma, StatutCommande } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Prisma 7 connects to PostgreSQL through a driver adapter (the "pg" package).
// DATABASE_URL comes from .env, loaded at the top of server.js.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const router = express.Router();

const MAX_INT = 2147483647; // largest value of a PostgreSQL "integer" column
const STATUTS = Object.values(StatutCommande); // EN_ATTENTE, PAYEE, EXPEDIEE...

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

// Returns an error message if statut is not one of the allowed values, or null.
function validateStatut(statut) {
  if (!STATUTS.includes(statut)) {
    return `statut doit être une de ces valeurs : ${STATUTS.join(", ")}`;
  }
  return null;
}

// Validates the body of POST /commandes.
function validateNewCommande(body) {
  checkBodyIsObject(body);
  const errors = [];

  if (body.clientId === undefined) {
    errors.push("clientId est obligatoire");
  } else if (!isPositiveInt(body.clientId)) {
    errors.push("clientId doit être un entier positif");
  }

  if (body.statut !== undefined) {
    const message = validateStatut(body.statut);
    if (message) errors.push(message);
  }

  if (errors.length > 0) {
    throw httpError(400, "Données invalides", errors);
  }

  const data = { clientId: body.clientId };
  if (body.statut !== undefined) data.statut = body.statut;
  return data;
}

// Validates the body of PATCH /commandes/:id (only statut can change).
function validateCommandeUpdate(body) {
  checkBodyIsObject(body);

  if (body.statut === undefined) {
    throw httpError(400, "Aucun champ à modifier", ["Champ accepté : statut"]);
  }
  const message = validateStatut(body.statut);
  if (message) {
    throw httpError(400, "Données invalides", [message]);
  }
  return { statut: body.statut };
}

// Sum of quantite x prixUnitaire, using Decimal to avoid rounding errors.
function computeTotal(lignes) {
  const total = lignes.reduce(
    (sum, ligne) => sum.add(ligne.prixUnitaire.mul(ligne.quantite)),
    new Prisma.Decimal(0)
  );
  return total.toFixed(2);
}

// GET /commandes : all commandes, with their client's name
router.get("/", async (req, res) => {
  const commandes = await prisma.commande.findMany({
    orderBy: { id: "asc" },
    include: { client: { select: { id: true, nom: true, prenom: true } } },
  });
  res.status(200).json(commandes);
});

// GET /commandes/:id : one commande, with its client, its lignes and its total
router.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const commande = await prisma.commande.findUnique({
    where: { id },
    include: { client: true, lignes: { orderBy: { id: "asc" } } },
  });

  if (!commande) {
    throw httpError(404, `Commande ${id} introuvable`);
  }
  res.status(200).json({ ...commande, total: computeTotal(commande.lignes) });
});

// POST /commandes : create a commande for an existing client
router.post("/", async (req, res) => {
  const data = validateNewCommande(req.body);

  const client = await prisma.client.findUnique({ where: { id: data.clientId } });
  if (!client) {
    throw httpError(404, `Client ${data.clientId} introuvable`);
  }

  const commande = await prisma.commande.create({ data });
  res.status(201).json(commande);
});

// PATCH /commandes/:id : change the statut of a commande
router.patch("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const data = validateCommandeUpdate(req.body);
  const commande = await prisma.commande.update({ where: { id }, data });
  res.status(200).json(commande);
});

// DELETE /commandes/:id : delete a commande (its lignes are deleted too)
router.delete("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const commande = await prisma.commande.delete({ where: { id } });
  res.status(200).json({ message: `Commande ${id} supprimée`, commande });
});

export default router;
