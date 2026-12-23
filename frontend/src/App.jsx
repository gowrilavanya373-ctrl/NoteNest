
import { useState, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import { jsPDF } from "jspdf";
import "./App.css";
import { io } from "socket.io-client";

const API_URL = "https://notenest-backend-lllq.onrender.com/notes";

function App() {
  const [notes, setNotes] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedTag, setSelectedTag] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [previewMode, setPreviewMode] = useState(false);

  const [form, setForm] = useState({
    title: "",
    content: "",
    tags: "",
    colour: "yellow"
  });

  // GET: Load notes from MongoDB
  async function fetchNotes() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(API_URL);

      if (!response.ok) {
        throw new Error("Could not load notes");
      }

      const data = await response.json();
      setNotes(data);

    } catch (err) {
      setError(
        "Unable to load notes. Check whether your backend is running."
      );
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  // Load notes when website opens
  useEffect(() => {
    fetchNotes();
  }, []);

  // LIVE SYNCHRONISATION using Socket.IO
  useEffect(() => {
    const socket = io("https://notenest-backend-lllq.onrender.com");

    socket.on("note:created", (newNote) => {
      setNotes((prev) => {
        const exists = prev.some(
          (note) => note._id === newNote._id
        );

        if (exists) return prev;

        return [newNote, ...prev];
      });
    });

    socket.on("note:updated", (updatedNote) => {
      setNotes((prev) =>
        prev.map((note) =>
          note._id === updatedNote._id
            ? updatedNote
            : note
        )
      );
    });

    socket.on("note:deleted", (deletedId) => {
      setNotes((prev) =>
        prev.filter((note) => note._id !== deletedId)
      );
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Close the note form
  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setPreviewMode(false);

    setForm({
      title: "",
      content: "",
      tags: "",
      colour: "yellow"
    });
  }

  // Open a new note form
  function openNewNote() {
    setEditingId(null);
    setPreviewMode(false);

    setForm({
      title: "",
      content: "",
      tags: "",
      colour: "yellow"
    });

    setShowForm(true);
  }

  // POST and PUT: Save or update notes
  async function saveNote(e) {
    e.preventDefault();

    if (!form.title.trim()) return;

    const noteData = {
      title: form.title.trim(),
      content: form.content,
      tags: form.tags
        .split(",")
        .map(tag => tag.trim())
        .filter(Boolean),
      colour: form.colour
    };

    try {
      const url = editingId
        ? `${API_URL}/${editingId}`
        : API_URL;

      const response = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(noteData)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to save note");
      }

      // Update the current tab
      // Socket.IO updates other tabs
      if (editingId) {
        setNotes(prev =>
          prev.map(note =>
            note._id === editingId ? data.note : note
          )
        );
      } else {
        setNotes(prev => {
          const exists = prev.some(
            note => note._id === data.note._id
          );

          return exists ? prev : [data.note, ...prev];
        });
      }

      closeForm();

    } catch (err) {
      alert(err.message);
    }
  }

  // Edit an existing note
  function editNote(note) {
    setEditingId(note._id);

    setForm({
      title: note.title,
      content: note.content,
      tags: (note.tags || []).join(", "),
      colour: note.colour
    });

    setPreviewMode(false);
    setShowForm(true);
  }

  // DELETE a note
  async function deleteNote(id) {
    if (!window.confirm("Are you sure you want to delete this note?")) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/${id}`, {
        method: "DELETE"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to delete note");
      }

      setNotes(prev =>
        prev.filter(note => note._id !== id)
      );

    } catch (err) {
      alert(err.message);
    }
  }

  // Pin or unpin a note
  async function togglePin(note) {
    try {
      const response = await fetch(`${API_URL}/${note._id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          pinned: !note.pinned
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to update pin");
      }

      setNotes(prev =>
        prev.map(item =>
          item._id === note._id ? data.note : item
        )
      );

    } catch (err) {
      alert(err.message);
    }
  }

  // EXPORT NOTES AS MARKDOWN
  function exportMarkdown() {
    if (notes.length === 0) {
      alert("There are no notes to export!");
      return;
    }

    const markdownContent = notes.map(note => {
      const tags = (note.tags || [])
        .map(tag => `#${tag}`)
        .join(", ");

      return `# ${note.title}

${note.content || ""}

**Tags:** ${tags}

**Pinned:** ${note.pinned ? "Yes" : "No"}

---
`;
    }).join("\n");

    const blob = new Blob([markdownContent], {
      type: "text/markdown;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "NoteNest_Notes.md";

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // EXPORT NOTES AS PDF
  function exportPDF() {
    if (notes.length === 0) {
      alert("There are no notes to export!");
      return;
    }

    const doc = new jsPDF();

    let y = 20;
    const pageHeight = doc.internal.pageSize.getHeight();
    const pageWidth = doc.internal.pageSize.getWidth();

    // Helper function to add text with page handling
    function addText(text, fontSize, fontStyle = "normal") {
      doc.setFont("helvetica", fontStyle);
      doc.setFontSize(fontSize);

      const lines = doc.splitTextToSize(
        String(text || ""),
        pageWidth - 30
      );

      const lineHeight = fontSize * 0.4 + 2;

      lines.forEach(line => {
        if (y > pageHeight - 20) {
          doc.addPage();
          y = 20;
        }

        doc.text(line, 15, y);
        y += lineHeight;
      });
    }

    // PDF heading
    addText("NoteNest - My Notes", 20, "bold");
    y += 8;

    notes.forEach((note, index) => {
      // Note title
      addText(note.title, 15, "bold");
      y += 2;

      // Note content
      addText(note.content || "No content", 11);
      y += 3;

      // Note tags
      const tags = (note.tags || []).join(", ");
      addText("Tags: " + (tags || "None"), 10);

      // Pin status
      addText(
        "Pinned: " + (note.pinned ? "Yes" : "No"),
        10
      );

      y += 5;

      // Divider between notes
      if (index !== notes.length - 1) {
        if (y > pageHeight - 20) {
          doc.addPage();
          y = 20;
        } else {
          doc.line(15, y, pageWidth - 15, y);
          y += 10;
        }
      }
    });

    doc.save("NoteNest_Notes.pdf");
  }

  // Get all available tags
  const allTags = [
    "All",
    ...new Set(notes.flatMap(note => note.tags || []))
  ];

  // Search and filter notes
  const filteredNotes = notes
    .filter(note =>
      (
        note.title.toLowerCase().includes(search.toLowerCase()) ||
        note.content.toLowerCase().includes(search.toLowerCase())
      ) &&
      (
        selectedTag === "All" ||
        (note.tags || []).includes(selectedTag)
      )
    )
    .sort((a, b) => Number(b.pinned) - Number(a.pinned));

  return (
    <div className="app">

      {/* HEADER */}
      <header className="header">

        <div className="logo">✦ NoteNest</div>

        <span className="header-text">
          Your thoughts, beautifully organised.
        </span>

        {/* EXPORT AND NEW NOTE BUTTONS */}
        <div className="export-buttons">

          <button
            className="export-button"
            onClick={exportPDF}
          >
            Export PDF
          </button>

          <button
            className="export-button"
            onClick={exportMarkdown}
          >
            Export Markdown
          </button>

          <button
            className="add-button"
            onClick={openNewNote}
          >
            + New Note
          </button>

        </div>

      </header>

      <main className="main">

        <section className="welcome">
          <p className="eyebrow">YOUR PERSONAL SPACE</p>

          <h1>Every thought deserves a place.</h1>

          <p>Create, organise and keep track of your ideas.</p>
        </section>

        {/* SEARCH */}
        <input
          className="search"
          placeholder="🔍 Search your notes..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />

        {/* TAG FILTER */}
        <div className="toolbar">

          <h2>My Notes ({filteredNotes.length})</h2>

          <div className="tags">
            {allTags.map(tag => (
              <button
                key={tag}
                className={selectedTag === tag ? "tag active" : "tag"}
                onClick={() => setSelectedTag(tag)}
              >
                {tag}
              </button>
            ))}
          </div>

        </div>

        {loading && <p>Loading your notes...</p>}

        {error && <p className="empty">{error}</p>}

        {/* NOTES GRID */}
        {!loading && !error && (
          <section className="notes-grid">

            {filteredNotes.map(note => (
              <article
                key={note._id}
                className={`note-card ${note.colour}`}
              >

                <div className="note-top">

                  <span>
                    {note.pinned ? "📌 Pinned" : "📝 Note"}
                  </span>

                  <button onClick={() => togglePin(note)}>
                    {note.pinned ? "Unpin" : "Pin"}
                  </button>

                </div>

                <h3>{note.title}</h3>

                {/* MARKDOWN DISPLAY */}
                <div className="note-content markdown-preview">
                  <ReactMarkdown>
                    {note.content || ""}
                  </ReactMarkdown>
                </div>

                <div className="note-tags">
                  {(note.tags || []).map((tag, i) => (
                    <span key={i}>#{tag}</span>
                  ))}
                </div>

                <div className="note-bottom">

                  <small>
                    {new Date(note.createdAt).toLocaleDateString()}
                  </small>

                  <div>
                    <button onClick={() => editNote(note)}>
                      Edit
                    </button>

                    <button onClick={() => deleteNote(note._id)}>
                      Delete
                    </button>
                  </div>

                </div>

              </article>
            ))}

          </section>
        )}

        {!loading && !error && filteredNotes.length === 0 && (
          <p className="empty">
            No notes found. Create a new note!
          </p>
        )}

      </main>

      {/* CREATE AND EDIT FORM */}
      {showForm && (
        <div className="modal-overlay">

          <form className="note-form" onSubmit={saveNote}>

            <h2>
              {editingId ? "Edit Note" : "Create a Note"}
            </h2>

            <label>Title</label>

            <input
              placeholder="Enter note title"
              value={form.title}
              onChange={e =>
                setForm({ ...form, title: e.target.value })
              }
              required
            />

            <label>Content</label>

            {/* MARKDOWN EDIT AND PREVIEW */}
            <div className="markdown-toolbar">

              <button
                type="button"
                className={!previewMode ? "markdown-active" : ""}
                onClick={() => setPreviewMode(false)}
              >
                Edit
              </button>

              <button
                type="button"
                className={previewMode ? "markdown-active" : ""}
                onClick={() => setPreviewMode(true)}
              >
                Preview
              </button>

            </div>

            {previewMode ? (

              <div className="markdown-preview markdown-editor-preview">

                {form.content.trim() ? (
                  <ReactMarkdown>
                    {form.content}
                  </ReactMarkdown>
                ) : (
                  <p>
                    Nothing to preview yet. Write something first!
                  </p>
                )}

              </div>

            ) : (

              <textarea
                placeholder={"Write your thoughts using Markdown...\n\n# Heading\n**Bold text**\n- First item\n- Second item"}
                value={form.content}
                onChange={e =>
                  setForm({ ...form, content: e.target.value })
                }
              />

            )}

            <label>Tags (separate with commas)</label>

            <input
              placeholder="Study, Personal, Work"
              value={form.tags}
              onChange={e =>
                setForm({ ...form, tags: e.target.value })
              }
            />

            <label>Card Colour</label>

            <select
              value={form.colour}
              onChange={e =>
                setForm({ ...form, colour: e.target.value })
              }
            >
              <option value="yellow">Yellow</option>
              <option value="pink">Pink</option>
              <option value="blue">Blue</option>
              <option value="green">Green</option>
            </select>

            <div className="form-buttons">

              <button type="button" onClick={closeForm}>
                Cancel
              </button>

              <button type="submit" className="save-button">
                Save Note
              </button>

            </div>

          </form>

        </div>
      )}

    </div>
  );
}

export default App;
