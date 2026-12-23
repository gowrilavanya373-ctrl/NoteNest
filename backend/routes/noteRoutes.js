
const express = require("express");
const mongoose = require("mongoose");
const Note = require("../models/Note");

const router = express.Router();

// CREATE a new note
router.post("/", async (req, res) => {
  try {
    const { title, content, tags, colour, pinned } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({
        message: "Note title is required"
      });
    }

    const note = await Note.create({
      title,
      content,
      tags,
      colour,
      pinned
    });

    // Notify all connected users
    req.app.get("io").emit("note:created", note);

    res.status(201).json({
      message: "Note created successfully",
      note
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// READ all notes
router.get("/", async (req, res) => {
  try {
    const notes = await Note.find().sort({
      pinned: -1,
      createdAt: -1
    });

    res.status(200).json(notes);

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// UPDATE a note
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid note ID"
      });
    }

    const note = await Note.findByIdAndUpdate(
      id,
      req.body,
      {
        new: true,
        runValidators: true
      }
    );

    if (!note) {
      return res.status(404).json({
        message: "Note not found"
      });
    }

    // Notify all connected users
    req.app.get("io").emit("note:updated", note);

    res.status(200).json({
      message: "Note updated successfully",
      note
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE a note
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid note ID"
      });
    }

    const note = await Note.findByIdAndDelete(id);

    if (!note) {
      return res.status(404).json({
        message: "Note not found"
      });
    }

    // Notify all connected users
    req.app.get("io").emit("note:deleted", id);

    res.status(200).json({
      message: "Note deleted successfully"
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
