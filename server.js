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
