const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true } // toujours le hash, jamais le mot de passe en clair
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
