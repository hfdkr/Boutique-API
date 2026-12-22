// Must be the first import: loads .env before the routes read process.env.
import "dotenv/config";

import express from "express";
import clientsRouter from "./routes/clients.js";
import commandesRouter from "./routes/commandes.js";
import lignesCommandeRouter from "./routes/lignesCommande.js";
import categoriesRouter from "./routes/categories.js";
import produitsRouter from "./routes/produits.js";
import avisRouter from "./routes/avis.js";
import notFound from "./middlewares/notFound.js";
import errorHandler from "./middlewares/errorHandler.js";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL manquant : ajoutez-le dans le fichier .env");
}

const app = express();
const PORT = process.env.PORT || 3000;

// CORS: lets the frontend (served by VS Code Live Server) call this API.
// A browser only lets a page read answers from another address (origin)
// if the server sends Access-Control-Allow-Origin with that origin.
const ALLOWED_ORIGINS = ["http://127.0.0.1:5500", "http://localhost:5500"];

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Vary", "Origin");
  }
  // Before a POST/PATCH/DELETE with JSON, the browser sends an OPTIONS
  // "preflight" request to ask for permission: answer it with no content.
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});

// Placed after CORS so that even "invalid JSON" errors carry the CORS headers.
app.use(express.json());

app.use("/clients", clientsRouter);
app.use("/commandes", commandesRouter);
app.use("/lignesCommande", lignesCommandeRouter);
app.use("/categories", categoriesRouter);
app.use("/produits", produitsRouter);
app.use("/avis", avisRouter);

// Must stay after all routes.
app.use(notFound);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Boutique API démarrée sur http://localhost:${PORT}`);
});
