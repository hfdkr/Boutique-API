// Centralized error handler: every error thrown in a route ends up here.
// Express 5 forwards errors from async route handlers automatically.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Invalid JSON in the request body (thrown by express.json()).
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Le corps de la requête n'est pas un JSON valide" });
  }

  // Prisma: unique constraint violated (e.g. email already used).
  if (err.code === "P2002") {
    return res.status(409).json({ error: "Cette valeur est déjà utilisée", fields: err.meta?.target });
  }

  // Prisma: foreign key constraint (e.g. deleting a client who still has commandes).
  if (err.code === "P2003") {
    return res.status(409).json({ error: "Opération impossible : cette ressource est liée à d'autres données" });
  }

  // Prisma: record to update or delete does not exist.
  if (err.code === "P2025") {
    return res.status(404).json({ error: "Ressource introuvable" });
  }

  // Errors we created ourselves with a status (400, 404...).
  if (err.status && err.status < 500) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }

  // Anything else is an unexpected server error: log it, hide the details.
  console.error(err);
  return res.status(500).json({ error: "Erreur interne du serveur" });
}

export default errorHandler;
