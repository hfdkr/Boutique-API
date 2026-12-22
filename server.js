// Load .env first, before the other files read process.env.
require("dotenv").config({ quiet: true });

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL manquant : ajoutez-le dans le fichier .env");
}

const express = require("express");
const clientsRouter = require("./routes/clients");
const notFound = require("./middlewares/notFound");
const errorHandler = require("./middlewares/errorHandler");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.use("/clients", clientsRouter);

// Must stay after all routes.
app.use(notFound);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Boutique API démarrée sur http://localhost:${PORT}`);
});
