const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("./models/User");

// Configuration lue depuis les variables d'environnement (aucun secret dans le code)
const { PORT = 3001, MONGO_URI, JWT_SECRET, JWT_EXPIRES_IN = "1h" } = process.env;

if (!MONGO_URI || !JWT_SECRET) {
  console.error("MONGO_URI et JWT_SECRET sont obligatoires");
  process.exit(1);
}

const app = express();
app.use(express.json());

const isText = (value) => typeof value === "string" && value.trim() !== "";

app.get("/health", (req, res) => {
  res.json({ status: "OK", service: "auth-service" });
});

// POST /register : créer un compte
app.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!isText(name) || !isText(email) || !isText(password)) {
      return res.status(400).json({ error: "name, email et password sont obligatoires" });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Le mot de passe doit contenir au moins 6 caractères" });
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ error: "Cet email est déjà utilisé" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password: hashedPassword });

    res.status(201).json({ id: user._id, name: user.name, email: user.email });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
});

// POST /login : vérifier les identifiants et renvoyer un JWT
app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!isText(email) || !isText(password)) {
      return res.status(400).json({ error: "email et password sont obligatoires" });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    const passwordOk = user && (await bcrypt.compare(password, user.password));

    if (!passwordOk) {
      return res.status(401).json({ error: "Email ou mot de passe incorrect" });
    }

    const token = jwt.sign(
      { sub: user._id.toString(), email: user.email },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    res.json({ token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
});

// GET /me : profil de l'utilisateur dont l'id a été vérifié par la gateway
app.get("/me", async (req, res) => {
  try {
    const userId = req.header("x-user-id");

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({ error: "Utilisateur non authentifié" });
    }

    const user = await User.findById(userId).select("-password");
    if (!user) {
      return res.status(404).json({ error: "Utilisateur introuvable" });
    }

    res.json({ id: user._id, name: user.name, email: user.email, createdAt: user.createdAt });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
});

mongoose
  .connect(MONGO_URI)
  .then(() => {
    console.log("auth-service connecté à MongoDB");
    app.listen(PORT, "0.0.0.0", () => console.log(`auth-service sur le port ${PORT}`));
  })
  .catch((err) => {
    console.error("Connexion MongoDB impossible :", err.message);
    process.exit(1);
  });
