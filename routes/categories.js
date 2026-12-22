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

function validateCategorie(body, isPartial) {
  checkBodyIsObject(body);
  const data = {};
  const errors = [];

  if (body.nom === undefined) {
    if (!isPartial) errors.push("nom est obligatoire");
  } else if (typeof body.nom !== "string" || body.nom.trim() === "") {
    errors.push("nom doit être un texte non vide");
  } else {
    data.nom = body.nom.trim();
  }

  if (body.description !== undefined) {
    if (body.description === null) {
      data.description = null;
    } else if (typeof body.description !== "string") {
      errors.push("description doit être du texte");
    } else {
      data.description = body.description.trim();
    }
  }

  if (errors.length) throw httpError(400, "Données invalides", errors);
  if (isPartial && Object.keys(data).length === 0) {
    throw httpError(400, "Aucun champ à modifier", ["Champs acceptés : nom, description"]);
  }
  return data;
}

router.get("/", async (req, res) => {
  res.status(200).json(await prisma.categorie.findMany({ orderBy: { id: "asc" } }));
});

router.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const categorie = await prisma.categorie.findUnique({
    where: { id },
    include: { produits: true },
  });
  if (!categorie) throw httpError(404, `Categorie ${id} introuvable`);
  res.status(200).json(categorie);
});

router.post("/", async (req, res) => {
  const data = validateCategorie(req.body, false);
  res.status(201).json(await prisma.categorie.create({ data }));
});

router.patch("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const data = validateCategorie(req.body, true);
  res.status(200).json(await prisma.categorie.update({ where: { id }, data }));
});

router.delete("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const categorie = await prisma.categorie.delete({ where: { id } });
  res.status(200).json({ message: `Categorie ${id} supprimée`, categorie });
});

export default router;