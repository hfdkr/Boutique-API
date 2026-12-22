import express from "express";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });
const router = express.Router();
const MAX_INT = 2147483647;

function httpError(status, message, details) {
  const error = new Error(message);
  error.status = status;
  error.details = details;
  return error;
}

function parseId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0 || id > MAX_INT) {
    throw httpError(400, "L'id doit être un entier positif");
  }
  return id;
}

function checkBodyIsObject(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Le corps de la requête doit être un objet JSON");
  }
}

function isPositiveInt(value) {
  return Number.isInteger(value) && value > 0 && value <= MAX_INT;
}

function validateAvis(body, isPartial) {
  checkBodyIsObject(body);
  const data = {};
  const errors = [];

  if (body.note === undefined) {
    if (!isPartial) errors.push("note est obligatoire");
  } else if (!Number.isInteger(body.note) || body.note < 1 || body.note > 5) {
    errors.push("note doit être un entier compris entre 1 et 5");
  } else data.note = body.note;

  if (body.commentaire !== undefined) {
    if (body.commentaire === null) data.commentaire = null;
    else if (typeof body.commentaire !== "string") errors.push("commentaire doit être du texte");
    else data.commentaire = body.commentaire.trim();
  }

  if (body.clientId === undefined) {
    if (!isPartial) errors.push("clientId est obligatoire");
  } else if (!isPositiveInt(body.clientId)) {
    errors.push("clientId doit être un entier positif");
  } else data.clientId = body.clientId;

  if (body.produitId === undefined) {
    if (!isPartial) errors.push("produitId est obligatoire");
  } else if (!isPositiveInt(body.produitId)) {
    errors.push("produitId doit être un entier positif");
  } else data.produitId = body.produitId;

  if (errors.length) throw httpError(400, "Données invalides", errors);
  if (isPartial && Object.keys(data).length === 0) {
    throw httpError(400, "Aucun champ à modifier");
  }
  return data;
}

router.get("/", async (req, res) => {
  res.status(200).json(await prisma.avis.findMany({
    orderBy: { id: "asc" },
    include: { client: true, produit: true },
  }));
});

router.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const avis = await prisma.avis.findUnique({
    where: { id },
    include: { client: true, produit: true },
  });
  if (!avis) throw httpError(404, `Avis ${id} introuvable`);
  res.status(200).json(avis);
});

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

router.delete("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const avis = await prisma.avis.delete({ where: { id } });
  res.status(200).json({ message: `Avis ${id} supprimé`, avis });
});

export default router;