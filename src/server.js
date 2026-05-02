const path = require("path");
const fs = require("fs");
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const bcrypt = require("bcryptjs");
const multer = require("multer");
const mime = require("mime-types");

const { initDb, nowIso, nextId } = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, "..", "data");
const UPLOADS_DIR = path.join(__dirname, "..", "uploads");
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const store = initDb();

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(
  session({
    name: "pmc_admin_session",
    secret: process.env.SESSION_SECRET || "dev_secret_change_me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
    },
  })
);

app.use("/static", express.static(path.join(__dirname, "static")));
app.use("/uploads", express.static(UPLOADS_DIR));

app.use((req, res, next) => {
  const db = store.get();
  const settings = (db.site_settings || []).reduce((acc, item) => {
    acc[item.key] = item.value;
    return acc;
  }, {});
  res.locals.settings = settings;
  next();
});

function slugify(input) {
  return String(input || "")
    .trim()
    .toLowerCase()
    .replace(/['"]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.adminUserId) return next();
  return res.redirect("/admin/login");
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || "";
    const safeBase = slugify(path.basename(file.originalname, ext)) || "file";
    const stamp = Date.now();
    cb(null, `${safeBase}-${stamp}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
});

app.get("/", (req, res) => {
  const db = store.get();
  const postsSorted = [...db.posts].sort(
    (a, b) => new Date(b.published_at) - new Date(a.published_at)
  );
  const latestPost = postsSorted[0];
  const latestPosts = postsSorted.slice(0, 6);
  const latestNotice = [...db.notices].sort(
    (a, b) => new Date(b.published_at) - new Date(a.published_at)
  )[0];
  const latestPublication = [...db.publications].sort((a, b) => {
    const ay = Number(a.year) || 0;
    const by = Number(b.year) || 0;
    if (by !== ay) return by - ay;
    return (Number(b.id) || 0) - (Number(a.id) || 0);
  })[0];

  const doctorPreviews = [...db.faculty]
    .filter(doc => doc.featured)
    .sort((a, b) => (b.id || 0) - (a.id || 0));

  res.render("home", {
    latestPost,
    latestPosts,
    latestNotice,
    latestPublication,
    doctors: doctorPreviews,
    contact: {
      email: "pmchanaesthesia@gmail.com",
      address:
        "House # 25, Road # 2, Dhanmondi\nDhaka - 1205, Bangladesh",
      facebook: "https://facebook.com/",
      youtube: "https://youtube.com/",
    },
  });
});

app.get("/about", (req, res) => {
  res.render("about");
});

app.get("/faculty", (req, res) => {
  const db = store.get();
  const faculty = [...db.faculty].sort((a, b) => (b.id || 0) - (a.id || 0));
  res.render("faculty", { faculty });
});

app.get("/publications", (req, res) => {
  const db = store.get();
  const publications = [...db.publications].sort((a, b) => {
    const ay = Number(a.year) || 0;
    const by = Number(b.year) || 0;
    if (by !== ay) return by - ay;
    return (Number(b.id) || 0) - (Number(a.id) || 0);
  });
  res.render("publications", { publications });
});

app.get("/posts", (req, res) => {
  const db = store.get();
  const posts = [...db.posts].sort(
    (a, b) => new Date(b.published_at) - new Date(a.published_at)
  );
  res.render("posts", { posts });
});

app.get("/posts/:slug", (req, res) => {
  const db = store.get();
  const post = db.posts.find((p) => p.slug === req.params.slug);
  if (!post) return res.status(404).render("notfound");
  res.render("post_detail", { post });
});

app.get("/notices", (req, res) => {
  const db = store.get();
  const notices = [...db.notices].sort(
    (a, b) => new Date(b.published_at) - new Date(a.published_at)
  );
  res.render("notices", { notices });
});

app.get("/procedures", (req, res) => {
  const db = store.get();
  const procedures = [...db.procedures].sort((a, b) => (b.id || 0) - (a.id || 0));
  res.render("procedures", { procedures });
});

app.get("/contact", (req, res) => {
  res.render("contact", {
    contact: {
      email: "pmchanaesthesia@gmail.com",
      address:
        "House # 25, Road # 2, Dhanmondi\nDhaka - 1205, Bangladesh",
      facebook: "https://facebook.com/",
      youtube: "https://youtube.com/",
    },
  });
});

app.post("/newsletter/subscribe", (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return res.status(400).render("message", {
      title: "Invalid email",
      message: "Please enter a valid email address.",
      backHref: "/",
    });
  }
  const db = store.get();
  if (!db.newsletter_subscribers.find((s) => s.email === email)) {
    db.newsletter_subscribers.push({
      id: nextId(db.newsletter_subscribers),
      email,
      created_at: nowIso(),
    });
    store.set(db);
  }
  return res.render("message", {
    title: "Subscribed",
    message: "Thanks! You’ve been subscribed to the newsletter.",
    backHref: "/",
  });
});

app.get("/admin/login", (req, res) => {
  res.render("admin_login", { error: null });
});

app.post("/admin/login", (req, res) => {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "");

  const db = store.get();
  const user = db.admin_users.find((u) => u.username === username);
  if (!user) return res.status(401).render("admin_login", { error: "Invalid login." });

  const ok = bcrypt.compareSync(password, user.password_hash);
  if (!ok) return res.status(401).render("admin_login", { error: "Invalid login." });

  req.session.adminUserId = user.id;
  req.session.adminUsername = user.username;
  return res.redirect("/admin");
});

app.post("/admin/logout", requireAdmin, (req, res) => {
  req.session.destroy(() => res.redirect("/"));
});

app.get("/admin", requireAdmin, (req, res) => {
  res.render("admin_dashboard", { adminUsername: req.session.adminUsername });
});

function adminCrudRoutes({ basePath, table, fields, fileFields = [] }) {
  app.get(`/admin/${basePath}`, requireAdmin, (req, res) => {
    const db = store.get();
    const items = [...(db[table] || [])].sort((a, b) => (b.id || 0) - (a.id || 0));
    res.render("admin_list", { basePath, table, items, fields, fileFields });
  });

  app.get(`/admin/${basePath}/new`, requireAdmin, (req, res) => {
    res.render("admin_edit", {
      basePath,
      table,
      item: null,
      fields,
      fileFields,
      error: null,
    });
  });

  app.post(
    `/admin/${basePath}/new`,
    requireAdmin,
    upload.fields(fileFields.map((name) => ({ name, maxCount: 1 }))),
    (req, res) => {
      try {
        const db = store.get();
        if (!db[table]) db[table] = [];
        const data = {};
        for (const f of fields) {
          if (f === 'featured') {
            data[f] = req.body[f] === 'true';
          } else {
            data[f] = req.body[f] ?? null;
          }
        }
        for (const ff of fileFields) {
          const file = req.files && req.files[ff] && req.files[ff][0];
          if (file) data[ff] = `/uploads/${file.filename}`;
        }

        if (table === "posts") {
          const slug = slugify(data.slug || data.title);
          data.slug = slug;
          if (db.posts.some((p) => p.slug === slug)) {
            throw new Error("duplicate_slug");
          }
        }

        const row = {
          id: nextId(db[table]),
          ...data,
          created_at: nowIso(),
          updated_at: nowIso(),
        };
        if (table === "posts" || table === "notices") {
          row.published_at = data.published_at || nowIso();
        }
        db[table].push(row);
        store.set(db);
        return res.redirect(`/admin/${basePath}`);
      } catch (e) {
        return res.status(400).render("admin_edit", {
          basePath,
          table,
          item: null,
          fields,
          fileFields,
          error: "Could not create item. (Maybe duplicate slug?)",
        });
      }
    }
  );

  app.get(`/admin/${basePath}/:id`, requireAdmin, (req, res) => {
    const db = store.get();
    const item = (db[table] || []).find((r) => Number(r.id) === Number(req.params.id));
    if (!item) return res.status(404).render("notfound");
    res.render("admin_edit", {
      basePath,
      table,
      item,
      fields,
      fileFields,
      error: null,
    });
  });

  app.post(
    `/admin/${basePath}/:id`,
    requireAdmin,
    upload.fields(fileFields.map((name) => ({ name, maxCount: 1 }))),
    (req, res) => {
      const id = Number(req.params.id);
      const db = store.get();
      if (!db[table]) db[table] = [];
      const existing = db[table].find((r) => Number(r.id) === id);
      if (!existing) return res.status(404).render("notfound");

      const data = {};
      for (const f of fields) {
        if (f === 'featured') {
          data[f] = req.body[f] === 'true';
        } else {
          data[f] = req.body[f] ?? null;
        }
      }
      for (const ff of fileFields) {
        const file = req.files && req.files[ff] && req.files[ff][0];
        if (file) data[ff] = `/uploads/${file.filename}`;
      }

      if (table === "posts") {
        const slug = slugify(data.slug || data.title);
        data.slug = slug;
        if (db.posts.some((p) => p.slug === slug && Number(p.id) !== id)) {
          return res.status(400).render("admin_edit", {
            basePath,
            table,
            item: existing,
            fields,
            fileFields,
            error: "Slug already exists. Please choose a unique slug.",
          });
        }
      }

      Object.assign(existing, data);
      existing.updated_at = nowIso();
      if (table === "posts" || table === "notices") {
        existing.published_at = data.published_at || existing.published_at || nowIso();
      }
      store.set(db);

      return res.redirect(`/admin/${basePath}`);
    }
  );

  app.post(`/admin/${basePath}/:id/delete`, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const db = store.get();
    db[table] = (db[table] || []).filter((r) => Number(r.id) !== id);
    store.set(db);
    return res.redirect(`/admin/${basePath}`);
  });
}

adminCrudRoutes({
  basePath: "faculty",
  table: "faculty",
  fields: ["name", "title", "degrees", "role", "bio", "featured"],
  fileFields: ["photo_path"],
});

adminCrudRoutes({
  basePath: "publications",
  table: "publications",
  fields: ["title", "authors", "journal", "year", "link"],
  fileFields: ["pdf_path"],
});

adminCrudRoutes({
  basePath: "posts",
  table: "posts",
  fields: ["title", "slug", "excerpt", "body", "published_at"],
  fileFields: ["cover_image_path", "video_path"],
});

adminCrudRoutes({
  basePath: "notices",
  table: "notices",
  fields: ["title", "body", "published_at"],
  fileFields: ["attachment_path"],
});

adminCrudRoutes({
  basePath: "procedures",
  table: "procedures",
  fields: ["title", "summary", "details"],
  fileFields: ["photo_path", "video_path"],
});

adminCrudRoutes({
  basePath: "site_settings",
  table: "site_settings",
  fields: ["section", "key", "value"],
});

app.get("/uploads/:file", (req, res, next) => {
  const filePath = path.join(UPLOADS_DIR, req.params.file);
  if (!fs.existsSync(filePath)) return next();
  const type = mime.lookup(filePath) || "application/octet-stream";
  res.type(type);
  res.sendFile(filePath);
});

app.use((req, res) => res.status(404).render("notfound"));

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Server running at http://localhost:${PORT}`);
});

