const express = require("express");
const jwt = require("jsonwebtoken");
const axios = require("axios");

const {
  PORT = 3000,
  JWT_SECRET,
  AUTH_SERVICE_URL,
  TASK_SERVICE_URL,
  REQUEST_TIMEOUT_MS = 5000
} = process.env;

if (!JWT_SECRET || !AUTH_SERVICE_URL || !TASK_SERVICE_URL) {
  console.error("JWT_SECRET, AUTH_SERVICE_URL et TASK_SERVICE_URL sont obligatoires");
  process.exit(1);
}

const app = express();
app.use(express.json());

app.get("/health", (req, res) => {
  res.json({ status: "OK", service: "api-gateway" });
});

// Middleware : vérifie le JWT et extrait l'id de l'utilisateur
function authenticate(req, res, next) {
  const [scheme, token] = (req.header("authorization") || "").split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Token manquant" });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (!payload.sub) throw new Error("Token sans identifiant");
    req.userId = payload.sub;
    next();
      } catch (err) {
    console.error("JWT refusé :", err.message);
    return res.status(401).json({ error: "Token invalide ou expiré" });
  }
}

// Transmet la requête à un service interne et renvoie sa réponse au client
async function forward(req, res, serviceUrl, path, userId) {
  // En-têtes construits de zéro : un x-user-id envoyé par le client n'est jamais transmis
  const headers = { "Content-Type": "application/json" };
  if (userId) headers["x-user-id"] = userId;

  const hasBody = ["POST", "PUT", "PATCH"].includes(req.method);

  try {
    const response = await axios({
      method: req.method,
      url: serviceUrl + path,
      data: hasBody ? req.body : undefined,
      headers,
      timeout: Number(REQUEST_TIMEOUT_MS),
      validateStatus: () => true // les 4xx/5xx du service sont renvoyés tels quels
    });
    res.status(response.status).send(response.data);
  } catch (err) {
    // Ici : service éteint, injoignable ou trop lent
    console.error(`Service indisponible (${serviceUrl}) :`, err.code || err.message);
    res.status(503).json({ error: "Service temporairement indisponible" });
  }
}

// Routes publiques (sans token)
app.post("/auth/register", (req, res) => forward(req, res, AUTH_SERVICE_URL, "/register"));
app.post("/auth/login", (req, res) => forward(req, res, AUTH_SERVICE_URL, "/login"));

// Routes protégées
app.get("/auth/me", authenticate, (req, res) =>
  forward(req, res, AUTH_SERVICE_URL, "/me", req.userId)
);

app.use("/tasks", authenticate, (req, res) =>
  forward(req, res, TASK_SERVICE_URL, req.originalUrl, req.userId)
);

// Route inconnue
app.use((req, res) => {
  res.status(404).json({ error: "Route introuvable" });
});

// JSON mal formé ou erreur imprévue
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "JSON invalide" });
  }
  console.error(err);
  res.status(500).json({ error: "Erreur serveur" });
});

app.listen(PORT, "0.0.0.0", () => console.log(`api-gateway sur le port ${PORT}`));