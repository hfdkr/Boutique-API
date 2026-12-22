# Boutique API

REST API for a small online shop, built for a school group project.

| Tool | Version |
|---|---|
| Node.js | 24 |
| Express | 5 |
| Prisma ORM | 7 |
| PostgreSQL | 19 |

| Team member | Resources |
|---|---|
| Member A | Clients, Commandes, Lignes de commande |
| Member B | Catégories, Produits, Avis |

---

## 1. Project structure

```text
Boutique-API/
├── prisma/
│   ├── schema.prisma        # database models (shared by both members)
│   └── migrations/          # SQL migrations created by Prisma
├── routes/                  # one file per resource
│   ├── clients.js
│   ├── commandes.js
│   ├── lignesCommande.js
│   ├── categories.js
│   ├── produits.js
│   └── avis.js
├── middlewares/
│   ├── notFound.js          # 404 for unknown routes
│   └── errorHandler.js      # centralized error handling
├── prisma.config.js         # Prisma 7 configuration (database URL for migrations)
├── tests.http               # HTTP tests (VS Code REST Client)
├── .env                     # secrets, never committed
├── package.json
└── server.js                # Express application
```

The project uses **ES Modules** (`"type": "module"` in `package.json`): use `import` / `export`, and add `.js` to local imports (`import x from "./routes/x.js"`).

---

## 2. Installation

```bash
npm install
npx prisma generate
```

`npx prisma generate` creates the Prisma Client inside `node_modules`.
Run it again **after every change to `prisma/schema.prisma`** and after every fresh clone.

> Install Prisma 7, not 8: `npm install prisma` alone now installs a Prisma 8 pre-release.
> `package.json` uses `^7.10.1`, which stays on version 7.

---

## 3. PostgreSQL setup

1. Install PostgreSQL 19 and remember the password of the `postgres` user.
2. Check that you can connect (the password is asked without being shown):
   ```bash
   psql -U postgres -h localhost -d postgres
   ```
3. Create the database (or let the first migration create it):
   ```sql
   CREATE DATABASE boutique_db;
   ```

---

## 4. Environment configuration (`.env`)

Create a `.env` file at the project root:

```env
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/boutique_db?schema=public"
PORT=3000
```

- `.env` is in `.gitignore`: **never commit it** and never share your password.
- If the password contains special characters, replace them in the URL:

  | Character | `@` | `#` | `$` | `%` | `:` | `/` | `?` | `&` | `+` | space |
  |---|---|---|---|---|---|---|---|---|---|---|
  | Write | `%40` | `%23` | `%24` | `%25` | `%3A` | `%2F` | `%3F` | `%26` | `%2B` | `%20` |

  Example: the password `Ab$c@12` is written `Ab%24c%4012`.

---

## 5. Prisma setup (Prisma 7)

Prisma 7 works differently from older versions:

- The database URL is **not** in `schema.prisma` any more. Prisma CLI commands
  (`migrate`, `studio`…) read it from `prisma.config.js`, which loads `.env`.
- The application connects through a **driver adapter** (`@prisma/adapter-pg` + `pg`):
  ```js
  import { PrismaClient } from "@prisma/client";
  import { PrismaPg } from "@prisma/adapter-pg";

  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter });
  ```

Useful commands:

| Command | What it does |
|---|---|
| `npx prisma validate` | Checks that `schema.prisma` is correct |
| `npx prisma generate` | Creates the Prisma Client from the schema |
| `npx prisma migrate status` | Shows which migrations are applied |
| `npx prisma migrate dev --name <name>` | Creates **and applies** a new migration (changes the database) |
| `npx prisma studio` | Opens a web page to look at the data |

### Data model

```text
Client 1 ──── * Commande 1 ──── * LigneCommande * ──── 1 Produit * ──── 1 Categorie
   1                                                     1
   └──────────────────── * Avis * ───────────────────────┘
```

- A client has many commandes; a commande belongs to one client.
- A commande has many lignes; **deleting a commande deletes its lignes**.
- A ligne links one commande to one produit, with a `quantite` and the `prixUnitaire`
  at the moment of the order. The same produit can appear only once per commande.
- A client who still has commandes (or avis) **cannot be deleted** (409).

---

## 6. Start the server

```bash
npm run dev     # development: restarts automatically when a file is saved
npm start       # normal start
```

Expected output: `Boutique API démarrée sur http://localhost:3000`

---

## 7. API endpoints

All bodies are JSON. Send the header `Content-Type: application/json` with every POST and PATCH.

### Clients — Member A

| Method | URL | Description | Success |
|---|---|---|---|
| GET | `/clients` | All clients | 200 |
| GET | `/clients/:id` | One client | 200 |
| POST | `/clients` | Create a client | 201 |
| PATCH | `/clients/:id` | Update some fields | 200 |
| DELETE | `/clients/:id` | Delete a client | 200 |

| Field | Type | Rules |
|---|---|---|
| `nom` | text | required on POST, not empty |
| `prenom` | text | required on POST, not empty |
| `email` | text | required on POST, valid email, **unique** |
| `telephone` | text or `null` | optional, 6–20 characters: digits, spaces, `+ - . ( )` |
| `adresse` | text or `null` | optional |

### Commandes — Member A

| Method | URL | Description | Success |
|---|---|---|---|
| GET | `/commandes` | All commandes, with the client's name | 200 |
| GET | `/commandes/:id` | One commande, with its client, its lignes and its `total` | 200 |
| POST | `/commandes` | Create a commande for an existing client | 201 |
| PATCH | `/commandes/:id` | Change the `statut` (only field that can change) | 200 |
| DELETE | `/commandes/:id` | Delete a commande and its lignes | 200 |

| Field | Type | Rules |
|---|---|---|
| `clientId` | whole number | required on POST, the client must exist (else 404) |
| `statut` | text | optional on POST (default `EN_ATTENTE`), required on PATCH. One of: `EN_ATTENTE`, `PAYEE`, `EXPEDIEE`, `LIVREE`, `ANNULEE` (upper case) |

### Lignes de commande — Member A

| Method | URL | Description | Success |
|---|---|---|---|
| GET | `/lignesCommande` | All lignes | 200 |
| GET | `/lignesCommande/:id` | One ligne | 200 |
| POST | `/lignesCommande` | Add a produit to a commande | 201 |
| PATCH | `/lignesCommande/:id` | Change `quantite` and/or `prixUnitaire` | 200 |
| DELETE | `/lignesCommande/:id` | Remove a ligne | 200 |

| Field | Type | Rules |
|---|---|---|
| `commandeId` | whole number | required on POST, the commande must exist (else 404) |
| `produitId` | whole number | required on POST, the produit must exist (else 404) |
| `quantite` | whole number | required on POST, 1 or more |
| `prixUnitaire` | number or text | required on POST, more than 0, at most 2 decimals (`19.99` or `"19.99"`) |

`commandeId` and `produitId` cannot be changed with PATCH.
Prices are returned as **text** (for example `"19.99"`) so that no precision is lost.

### Catégories, Produits, Avis — Member B

Routes `/categories`, `/produits` and `/avis` (same 5 operations). See Member B's section.

### Status codes

| Code | Meaning in this API |
|---|---|
| 200 | Request succeeded |
| 201 | Resource created |
| 400 | Invalid data: missing field, wrong type, invalid JSON, invalid id |
| 404 | Resource or route not found |
| 409 | Conflict: value already used (email, same produit twice in a commande), or resource still linked to other data |
| 500 | Unexpected server error (details are only written in the server console) |

Error responses always have this shape:

```json
{
  "error": "Données invalides",
  "details": ["prenom est obligatoire", "email est obligatoire"]
}
```

---

## 8. Testing with Postman (Clients, Commandes, Lignes de commande)

### Setup

1. Start the server (`npm run dev`).
2. In Postman, create an **environment** with a variable `baseUrl` = `http://localhost:3000`.
3. For every POST and PATCH: **Body → raw → JSON**. Postman then adds the header
   `Content-Type: application/json` automatically.
4. Write down the `id` returned by each POST: the next requests need it.
   The ids below (`1`) are examples; use the ones you receive.

Run the requests **in this order**: each step needs the data created by the previous ones.

### Step 1 — Clients

**1.1 Create a client** — `POST {{baseUrl}}/clients` → **201**

```json
{
  "nom": "Alaoui",
  "prenom": "Sara",
  "email": "sara.alaoui@example.com",
  "telephone": "+212 6 12 34 56 78",
  "adresse": "12 rue des Fleurs, Casablanca"
}
```

Expected response (shape):

```json
{
  "id": 1,
  "nom": "Alaoui",
  "prenom": "Sara",
  "email": "sara.alaoui@example.com",
  "telephone": "+212 6 12 34 56 78",
  "adresse": "12 rue des Fleurs, Casablanca",
  "createdAt": "2026-12-22T10:00:00.000Z",
  "updatedAt": "2026-12-22T10:00:00.000Z"
}
```

**1.2 Get all clients** — `GET {{baseUrl}}/clients` → **200**, a list `[ {...} ]`

**1.3 Get one client** — `GET {{baseUrl}}/clients/1` → **200**

**1.4 Update a client** — `PATCH {{baseUrl}}/clients/1` → **200**, the updated client

```json
{
  "telephone": "+212 6 98 76 54 32",
  "adresse": null
}
```

### Step 2 — A produit to order (Member B's endpoints)

A ligne de commande needs an existing produit.

**2.1** `POST {{baseUrl}}/categories` → **201**

```json
{ "nom": "Vêtements", "description": "T-shirts, pulls et pantalons" }
```

**2.2** `POST {{baseUrl}}/produits` → **201** (use the `id` of the categorie)

```json
{ "nom": "T-shirt coton bio", "prix": 19.99, "stock": 50, "categorieId": 1 }
```

### Step 3 — Commandes

**3.1 Create a commande** — `POST {{baseUrl}}/commandes` → **201**

```json
{ "clientId": 1 }
```

Response: the commande with `"statut": "EN_ATTENTE"` (default value).

**3.2 Get all commandes** — `GET {{baseUrl}}/commandes` → **200**, each commande with `client: { id, nom, prenom }`

**3.3 Update the statut** — `PATCH {{baseUrl}}/commandes/1` → **200**

```json
{ "statut": "PAYEE" }
```

### Step 4 — Lignes de commande

**4.1 Add a ligne** — `POST {{baseUrl}}/lignesCommande` → **201**

```json
{
  "commandeId": 1,
  "produitId": 1,
  "quantite": 2,
  "prixUnitaire": 19.99
}
```

Response: the ligne, with `"prixUnitaire": "19.99"` (text).

**4.2 Get all lignes** — `GET {{baseUrl}}/lignesCommande` → **200**

**4.3 Get one ligne** — `GET {{baseUrl}}/lignesCommande/1` → **200**

**4.4 Update a ligne** — `PATCH {{baseUrl}}/lignesCommande/1` → **200**

```json
{ "quantite": 3, "prixUnitaire": "18.50" }
```

**4.5 Check the total** — `GET {{baseUrl}}/commandes/1` → **200**

The response contains `client`, `lignes` and `"total": "55.50"` (3 × 18.50).

### Step 5 — Error cases

| Request | Body | Expected |
|---|---|---|
| `POST /clients` | `{ "nom": "Benali" }` | **400** `prenom est obligatoire`, `email est obligatoire` |
| `POST /clients` | `{ "nom": "", "prenom": "Youssef", "email": "pas-un-email" }` | **400** |
| `POST /clients` | same email as step 1.1 | **409** value already used |
| `POST /clients` | `{ "nom": "Test", }` (broken JSON) | **400** invalid JSON |
| `GET /clients/abc` | — | **400** invalid id |
| `GET /clients/999999` | — | **404** client not found |
| `DELETE /clients/1` | — (client still has a commande) | **409** |
| `POST /commandes` | `{ "clientId": 999999 }` | **404** client not found |
| `POST /commandes` | `{ "clientId": "abc", "statut": "PERDUE" }` | **400** |
| `PATCH /commandes/1` | `{ "clientId": 2 }` | **400** only `statut` can change |
| `GET /commandes/999999` | — | **404** |
| `POST /lignesCommande` | `{ "commandeId": 1 }` | **400** missing fields |
| `POST /lignesCommande` | `{ "commandeId": 1, "produitId": -1, "quantite": 0, "prixUnitaire": 9.999 }` | **400** |
| `POST /lignesCommande` | same produit again in commande 1 | **409** |
| `POST /lignesCommande` | `"produitId": 999999` | **404** produit not found |
| `POST /lignesCommande` | `"commandeId": 999999` | **404** commande not found |
| `GET /nope` | — | **404** route not found |

### Step 6 — Clean up (in this order)

1. `DELETE {{baseUrl}}/lignesCommande/1` → **200**
2. `DELETE {{baseUrl}}/commandes/1` → **200** (its other lignes are deleted too)
3. `DELETE {{baseUrl}}/clients/1` → **200** (possible now: no commande left)
4. `DELETE {{baseUrl}}/produits/1`, then `DELETE {{baseUrl}}/categories/1` → **200**

The same scenario is ready to run in VS Code in [`tests.http`](tests.http)
(extension **REST Client**): click **Send Request** above each block, from top to bottom.

---

## 9. Troubleshooting

| Problem | Solution |
|---|---|
| `DATABASE_URL manquant` | `.env` is missing or `DATABASE_URL` is misspelled |
| `P1000 Authentication failed` | The password in `DATABASE_URL` is wrong, or special characters are not encoded (section 4) |
| Every request returns 500, console shows `P2021` | Tables do not exist yet: run the migration |
| `Cannot find module '.prisma/client/default'` | Run `npx prisma generate` |
| `EADDRINUSE :3000` | The server is already running, or change `PORT` in `.env` |
| `require is not defined in ES module scope` | Use `import` instead of `require` (the project uses ES Modules) |
