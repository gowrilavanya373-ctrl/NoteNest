
const mongoose = require("mongoose");

const noteSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, "Note title is required"],
    trim: true
  },

  content: {
    type: String,
    default: ""
  },

  tags: {
    type: [String],
    default: []
  },

  colour: {
    type: String,
    default: "yellow"
  },

  pinned: {
    type: Boolean,
    default: false
  },

  createdAt: {
    type: Date,
    default: Date.now
  }
});

const Note = mongoose.model("Note", noteSchema);

module.exports = Note;
