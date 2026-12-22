// The only file that talks to the backend.
// Pages never call fetch() themselves: they use api.get(), api.post()...
// That way the base URL and the error handling live in one single place.

// Address of the Express API (see server.js). No secret here: the database
// password stays on the server, in the backend's .env file.
// Local (Live Server / file / tests): the API runs on port 3000.
// On Vercel the frontend and the API share one address, so use that address.
const HOST = globalThis.location?.hostname;
const IS_LOCAL = !HOST || HOST === "localhost" || HOST === "127.0.0.1";
export const API_URL = IS_LOCAL ? "http://localhost:3000" : globalThis.location.origin;

// French messages used when the API did not send its own message.
const DEFAULT_MESSAGES = {
  400: "Les données envoyées sont invalides.",
  404: "Élément introuvable.",
  409: "Opération impossible : conflit avec des données existantes.",
  500: "Erreur interne du serveur. Réessayez plus tard.",
};

const NETWORK_MESSAGE =
  `Impossible de contacter l'API (${API_URL}). Vérifiez que le serveur est démarré ` +
  "et qu'il autorise cette page (CORS).";

// Error thrown by every API call that did not succeed.
// - status: HTTP code (400, 404, 409, 500...), or 0 if the server could not be reached
// - details: list of validation problems sent by the API, if any
export class ApiError extends Error {
  constructor(status, message, details = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = Array.isArray(details) ? details : [];
  }
}

// Sends one request and returns the JSON answer.
// Throws an ApiError when the server cannot be reached or answers with an error.
async function request(method, path, body) {
  const options = { method, headers: { Accept: "application/json" } };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(API_URL + path, options);
  } catch {
    // fetch only fails like this when there is no answer we are allowed to read:
    // server stopped, wrong address, or answer blocked by the browser (CORS).
    throw new ApiError(0, NETWORK_MESSAGE);
  }

  const data = await readJson(response);

  if (!response.ok) {
    const message = data?.error || DEFAULT_MESSAGES[response.status] || `Erreur ${response.status}.`;
    throw new ApiError(response.status, message, data?.details);
  }
  return data;
}

// Reads the body as JSON. Returns null if the body is empty or not JSON.
async function readJson(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export const api = {
  get: (path) => request("GET", path),
  post: (path, body) => request("POST", path, body),
  patch: (path, body) => request("PATCH", path, body),
  delete: (path) => request("DELETE", path),
};
