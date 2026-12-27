const express = require("express");
const mongoose = require("mongoose");
const Task = require("./models/Task");

const { PORT = 3002, MONGO_URI } = process.env;

if (!MONGO_URI) {
  console.error("MONGO_URI est obligatoire");
  process.exit(1);
}

const app = express();
app.use(express.json());

const STATUSES = ["pending", "completed"];
const isText = (value) => typeof value === "string" && value.trim() !== "";

app.get("/health", (req, res) => {
  res.json({ status: "OK", service: "task-service" });
});

// Middleware : récupère l'id vérifié par la gateway (jamais celui du body)
function requireUser(req, res, next) {
  const userId = req.header("x-user-id");
  if (!userId || !mongoose.isValidObjectId(userId)) {
    return res.status(401).json({ error: "Utilisateur non authentifié" });
  }
  req.userId = userId;
  next();
}

// Middleware : un id mal formé ne peut correspondre à aucune tâche
function validTaskId(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: "Tâche introuvable" });
  }
  next();
}

app.use("/tasks", requireUser);

// POST /tasks : créer une tâche
app.post("/tasks", async (req, res) => {
  try {
    const { title, description = "", status = "pending" } = req.body;

    if (!isText(title)) {
      return res.status(400).json({ error: "title est obligatoire" });
    }
    if (typeof description !== "string") {
      return res.status(400).json({ error: "description doit être un texte" });
    }
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ error: "status doit être pending ou completed" });
    }

    // userId vient de la gateway : un userId envoyé dans le body est ignoré
    const task = await Task.create({ title, description, status, userId: req.userId });
    res.status(201).json(task);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
});

// GET /tasks : uniquement les tâches de l'utilisateur
app.get("/tasks", async (req, res) => {
  try {
    const tasks = await Task.find({ userId: req.userId }).sort({ createdAt: -1 });
    res.json(tasks);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
});

// GET /tasks/:id
app.get("/tasks/:id", validTaskId, async (req, res) => {
  try {
    const task = await Task.findOne({ _id: req.params.id, userId: req.userId });
    if (!task) return res.status(404).json({ error: "Tâche introuvable" });
    res.json(task);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
});

// PUT /tasks/:id : seuls title, description et status sont modifiables
app.put("/tasks/:id", validTaskId, async (req, res) => {
  try {
    const updates = {};
    const { title, description, status } = req.body;

    if (title !== undefined) {
      if (!isText(title)) return res.status(400).json({ error: "title ne peut pas être vide" });
      updates.title = title;
    }
    if (description !== undefined) {
      if (typeof description !== "string") {
        return res.status(400).json({ error: "description doit être un texte" });
      }
      updates.description = description;
    }
    if (status !== undefined) {
      if (!STATUSES.includes(status)) {
        return res.status(400).json({ error: "status doit être pending ou completed" });
      }
      updates.status = status;
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "Aucun champ à modifier (title, description, status)" });
    }

    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      updates,
      { new: true, runValidators: true }
    );
    if (!task) return res.status(404).json({ error: "Tâche introuvable" });
    res.json(task);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
});

// DELETE /tasks/:id
app.delete("/tasks/:id", validTaskId, async (req, res) => {
  try {
    const task = await Task.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!task) return res.status(404).json({ error: "Tâche introuvable" });
    res.json({ message: "Tâche supprimée", id: task._id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
});

mongoose
  .connect(MONGO_URI)
  .then(() => {
    console.log("task-service connecté à MongoDB");
    app.listen(PORT, "0.0.0.0", () => console.log(`task-service sur le port ${PORT}`));
  })
  .catch((err) => {
    console.error("Connexion MongoDB impossible :", err.message);
    process.exit(1);
  });