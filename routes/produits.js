import express from "express";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });
const router = express.Router();
const MAX_INT = 2147483647;
const PRICE_REGEX = /^\d{1,8}(\.\d{1,2})?$/;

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

function validateProduit(body, isPartial) {
  checkBodyIsObject(body);
  const data = {};
  const errors = [];

  if (body.nom === undefined) {
    if (!isPartial) errors.push("nom est obligatoire");
  } else if (typeof body.nom !== "string" || body.nom.trim() === "") {
    errors.push("nom doit être un texte non vide");
  } else data.nom = body.nom.trim();

  if (body.description !== undefined) {
    if (body.description === null) data.description = null;
    else if (typeof body.description !== "string") errors.push("description doit être du texte");
    else data.description = body.description.trim();
  }

  if (body.prix === undefined) {
    if (!isPartial) errors.push("prix est obligatoire");
  } else if (
    (typeof body.prix !== "number" && typeof body.prix !== "string") ||
    !PRICE_REGEX.test(String(body.prix)) ||
    Number(body.prix) <= 0
  ) {
    errors.push("prix doit être un prix positif avec au maximum 2 décimales");
  } else data.prix = String(body.prix);

  if (body.stock !== undefined) {
    if (!Number.isInteger(body.stock) || body.stock < 0 || body.stock > MAX_INT) {
      errors.push("stock doit être un entier positif ou nul");
    } else data.stock = body.stock;
  }

  if (body.categorieId === undefined) {
    if (!isPartial) errors.push("categorieId est obligatoire");
  } else if (!isPositiveInt(body.categorieId)) {
    errors.push("categorieId doit être un entier positif");
  } else data.categorieId = body.categorieId;

  if (errors.length) throw httpError(400, "Données invalides", errors);
  if (isPartial && Object.keys(data).length === 0) {
    throw httpError(400, "Aucun champ à modifier");
  }
  return data;
}

router.get("/", async (req, res) => {
  res.status(200).json(await prisma.produit.findMany({
    orderBy: { id: "asc" },
    include: { categorie: true },
  }));
});

router.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const produit = await prisma.produit.findUnique({
    where: { id },
    include: { categorie: true, avis: true },
  });
  if (!produit) throw httpError(404, `Produit ${id} introuvable`);
  res.status(200).json(produit);
});

router.post("/", async (req, res) => {
  const data = validateProduit(req.body, false);
  const categorie = await prisma.categorie.findUnique({ where: { id: data.categorieId } });
  if (!categorie) throw httpError(404, `Categorie ${data.categorieId} introuvable`);
  res.status(201).json(await prisma.produit.create({ data, include: { categorie: true } }));
});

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

router.delete("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const produit = await prisma.produit.delete({ where: { id } });
  res.status(200).json({ message: `Produit ${id} supprimé`, produit });
});

export default router;