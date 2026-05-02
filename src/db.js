const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");

const DATA_DIR = path.join(__dirname, "..", "data");
const DB_PATH = path.join(DATA_DIR, "app.json");

function nowIso() {
  return new Date().toISOString();
}

function ensureDbFile() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    const initial = {
      admin_users: [],
      faculty: [],
      publications: [],
      posts: [],
      notices: [],
      procedures: [],
      newsletter_subscribers: [],
      site_settings: [],
      _meta: { created_at: nowIso() },
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), "utf8");
  }
}

function load() {
  ensureDbFile();
  return JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
}

function save(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), "utf8");
}

function nextId(rows) {
  const max = rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0);
  return max + 1;
}

function seed(db) {
  if (!db.admin_users.find((u) => u.username === "admin")) {
    db.admin_users.push({
      id: nextId(db.admin_users),
      username: "admin",
      password_hash: bcrypt.hashSync("admin123", 10),
      created_at: nowIso(),
    });
  }

  if (db.posts.length === 0) {
    db.posts.push({
      id: nextId(db.posts),
      title: "Welcome to Anaesthesia, Analgesia & Critical Care",
      slug: "welcome",
      excerpt: "Advancing patient safety through precision, compassion & clinical excellence.",
      body: [
        "The Department of Anaesthesia, Analgesia & Critical Care Medicine at Popular Medical College & Hospital is committed to delivering the highest standards of perioperative care, pain management, and intensive care medicine in Bangladesh.",
        "",
        "We focus on evidence-based protocols, ultrasound-guided regional techniques, and training the next generation of specialists.",
      ].join("\n"),
      cover_image_path: null,
      video_path: null,
      published_at: nowIso(),
      created_at: nowIso(),
      updated_at: nowIso(),
    });
  }

  if (db.faculty.length === 0) {
    db.faculty.push({
      id: nextId(db.faculty),
      name: "Dr. Nusrat Hossain",
      title: "Associate Professor & Head of Department",
      degrees: "MBBS, MD (Anaesthesiology)",
      role: "Head of Department",
      bio: "Leads clinical, academic, and administrative functions with a commitment to excellence in patient care and postgraduate medical education.",
      photo_path: null,
      created_at: nowIso(),
      updated_at: nowIso(),
    });
    db.faculty.push({
      id: nextId(db.faculty),
      name: "Prof. A.K. Beg",
      title: "Chief Consultant",
      degrees: "MBBS, FCPS (Anaesthesiology)",
      role: "Chief Consultant",
      bio: "Senior consultant providing leadership in complex perioperative and critical care services.",
      photo_path: null,
      created_at: nowIso(),
      updated_at: nowIso(),
    });
  }
}

function initDb() {
  const db = load();
  seed(db);
  save(db);
  return {
    get: () => load(),
    set: (next) => save(next),
    path: DB_PATH,
  };
}

module.exports = { initDb, DB_PATH, nowIso, nextId };

