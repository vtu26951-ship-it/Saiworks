const crypto = require("crypto");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const cors = require("cors");
const dotenv = require("dotenv");
const express = require("express");
const multer = require("multer");
const mysql = require("mysql2/promise");

dotenv.config();

const app = express();
const rootDir = __dirname;
const uploadsDir = path.join(rootDir, "uploads", "designs");
const orderUploadsDir = path.join(rootDir, "uploads", "orders");
const realDesignDir = path.join(rootDir, "100");
const designFolderDir = path.join(rootDir, "Design");
const tempPdfUploadDir = path.join(rootDir, "uploads", "pdfs");

fs.mkdirSync(uploadsDir, { recursive: true });
fs.mkdirSync(orderUploadsDir, { recursive: true });
fs.mkdirSync(realDesignDir, { recursive: true });
fs.mkdirSync(designFolderDir, { recursive: true });
fs.mkdirSync(tempPdfUploadDir, { recursive: true });

const port = Number(process.env.PORT || 8080);
const jwtSecret = process.env.JWT_SECRET || "development-only-change-me";
const adminInviteCode = process.env.ADMIN_INVITE_CODE || "STITCH-ADMIN";
const isProduction = process.env.NODE_ENV === "production";
const pdfUploadLimitMb = Number(process.env.PDF_UPLOAD_LIMIT_MB || 600);
const allowedOrigins = String(process.env.ALLOWED_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (isProduction && jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must be at least 32 characters in production.");
}

const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || "127.0.0.1",
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || "root",
  password: process.env.MYSQL_PASSWORD || "",
  database: process.env.MYSQL_DATABASE || "stitch_atelier",
  waitForConnections: true,
  connectionLimit: 10,
});

const allowedImageExtensions = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);
const allowedImageMimes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

function isValidImageUpload(file) {
  const extension = path.extname(file.originalname || "").toLowerCase();
  return allowedImageExtensions.has(extension) && allowedImageMimes.has(String(file.mimetype || "").toLowerCase());
}

function imageFileFilter(_request, file, callback) {
  if (!isValidImageUpload(file)) {
    callback(new Error("Only PNG, JPG, WEBP, and GIF image uploads are allowed."));
    return;
  }
  callback(null, true);
}

function safeFileName(value) {
  return String(value || "")
    .trim()
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9 _()_-]+/gi, "")
    .replace(/\s+/g, " ")
    .slice(0, 90);
}

function safeCategoryName(value) {
  return safeFileName(value).replace(/^\.+|\.+$/g, "") || "Design";
}

function pdfFileFilter(_request, file, callback) {
  const extension = path.extname(file.originalname || "").toLowerCase();
  const mimetype = String(file.mimetype || "").toLowerCase();
  if (extension !== ".pdf" || !["application/pdf", "application/x-pdf"].includes(mimetype)) {
    callback(new Error("Only PDF uploads are allowed."));
    return;
  }
  callback(null, true);
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_request, _file, callback) => callback(null, uploadsDir),
    filename: (_request, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      const safeBase = path
        .basename(file.originalname, extension)
        .replace(/[^a-z0-9_-]+/gi, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 70);
      callback(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}-${safeBase}${extension}`);
    },
  }),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: imageFileFilter,
});

const realDesignUpload = multer({
  storage: multer.diskStorage({
    destination: (_request, _file, callback) => callback(null, realDesignDir),
    filename: (request, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase() || ".jpg";
      const safeCode = safeRealDesignCode(request.body.designCode || path.basename(file.originalname, extension));
      callback(null, `${safeCode}${extension}`);
    },
  }),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: imageFileFilter,
});

function safeRealDesignCode(value) {
  return String(value || "")
    .trim()
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9 _()_-]+/gi, "")
    .replace(/\s+/g, " ")
    .slice(0, 90);
}

function resolveRealDesignFile(file) {
  const base = path.basename(String(file || ""));
  const absolutePath = path.resolve(realDesignDir, base);
  if (!absolutePath.startsWith(realDesignDir)) return null;
  return { base, absolutePath };
}

const orderUpload = multer({
  storage: multer.diskStorage({
    destination: (_request, _file, callback) => callback(null, orderUploadsDir),
    filename: (_request, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      const safeBase = path
        .basename(file.originalname, extension)
        .replace(/[^a-z0-9_-]+/gi, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 70);
      callback(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}-${safeBase}${extension}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: imageFileFilter,
});

const pdfUpload = multer({
  storage: multer.diskStorage({
    destination: (_request, _file, callback) => callback(null, tempPdfUploadDir),
    filename: (_request, file, callback) => {
      const safeBase = safeFileName(path.basename(file.originalname, path.extname(file.originalname))) || "design-pdf";
      callback(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}-${safeBase}.pdf`);
    },
  }),
  limits: { fileSize: pdfUploadLimitMb * 1024 * 1024 },
  fileFilter: pdfFileFilter,
});

function securityHeaders(_request, response, next) {
  response.removeHeader("X-Powered-By");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  response.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://cdn.tailwindcss.com https://fonts.googleapis.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: https:",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
  );
  if (isProduction) {
    response.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
}

function createRateLimiter({ windowMs, max, keyPrefix }) {
  const hits = new Map();
  return (request, response, next) => {
    const now = Date.now();
    const ip = request.ip || request.socket.remoteAddress || "unknown";
    const user = request.user?.sub || "anonymous";
    const key = `${keyPrefix}:${user}:${ip}`;
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    entry.count += 1;
    if (entry.count > max) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      response.setHeader("Retry-After", String(retryAfter));
      response.status(429).json({ error: "Too many requests. Please try again later." });
      return;
    }
    next();
  };
}

const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 5, keyPrefix: "auth" });
const apiLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 60, keyPrefix: "api" });
const uploadLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 5, keyPrefix: "upload" });

app.use(securityHeaders);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || !isProduction || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error("Origin is not allowed by CORS."));
    },
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: false,
  }),
);
app.use("/api/auth", authLimiter);
app.use("/api", apiLimiter);
app.use(express.json({ limit: "1mb" }));
app.use("/uploads", express.static(path.join(rootDir, "uploads")));
app.use(express.static(rootDir));

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const derived = crypto.pbkdf2Sync(password, salt, 120000, 32, "sha256").toString("hex");
  return `pbkdf2_sha256$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  const [scheme, salt, hash] = String(storedHash || "").split("$");
  if (scheme !== "pbkdf2_sha256" || !salt || !hash) return false;
  const candidate = hashPassword(password, salt).split("$")[2];
  return crypto.timingSafeEqual(Buffer.from(candidate, "hex"), Buffer.from(hash, "hex"));
}

function base64Url(input) {
  return Buffer.from(JSON.stringify(input)).toString("base64url");
}

function signToken(user) {
  const header = base64Url({ alg: "HS256", typ: "JWT" });
  const payload = base64Url({
    sub: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + 60 * 60,
  });
  const signature = crypto.createHmac("sha256", jwtSecret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

function verifyToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  const expected = crypto.createHmac("sha256", jwtSecret).update(`${header}.${payload}`).digest("base64url");
  if (signature.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  if (data.exp && data.exp < Math.floor(Date.now() / 1000)) return null;
  return data;
}

function authRequired(request, response, next) {
  const token = request.headers.authorization?.replace(/^Bearer\s+/i, "");
  const user = verifyToken(token);
  if (!user) {
    response.status(401).json({ error: "Login required." });
    return;
  }
  request.user = user;
  next();
}

function adminRequired(request, response, next) {
  if (request.user?.role !== "admin") {
    response.status(403).json({ error: "Admin access required." });
    return;
  }
  next();
}

function publicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
  };
}

app.post("/api/auth/signup", async (request, response) => {
  const { name, email, password, role = "staff", adminCode = "" } = request.body;
  if (!name || !email || !password) {
    response.status(400).json({ error: "Name, email, and password are required." });
    return;
  }
  if (password.length < 8) {
    response.status(400).json({ error: "Password must be at least 8 characters." });
    return;
  }

  const normalizedRole = role === "admin" ? "admin" : "staff";
  if (normalizedRole === "admin" && adminCode !== adminInviteCode) {
    response.status(403).json({ error: "Valid admin invite code required." });
    return;
  }

  try {
    const [result] = await pool.execute(
      "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)",
      [name.trim(), email.trim().toLowerCase(), hashPassword(password), normalizedRole],
    );
    const user = { id: result.insertId, name: name.trim(), email: email.trim().toLowerCase(), role: normalizedRole };
    response.status(201).json({ user, token: signToken(user) });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      response.status(409).json({ error: "An account with this email already exists." });
      return;
    }
    console.error(error);
    response.status(500).json({ error: "Unable to create account." });
  }
});

app.post("/api/auth/login", async (request, response) => {
  const { email, password } = request.body;
  if (!email || !password) {
    response.status(400).json({ error: "Email and password are required." });
    return;
  }

  const [rows] = await pool.execute("SELECT * FROM users WHERE email = ? LIMIT 1", [email.trim().toLowerCase()]);
  const user = rows[0];
  if (!user || !verifyPassword(password, user.password_hash)) {
    response.status(401).json({ error: "Invalid email or password." });
    return;
  }

  response.json({ user: publicUser(user), token: signToken(user) });
});

app.get("/api/auth/me", authRequired, (request, response) => {
  response.json({ user: request.user });
});

app.get("/api/designs", async (_request, response) => {
  const [rows] = await pool.execute(
    `SELECT designs.id, designs.design_code, designs.total_stitches, designs.image_path,
            designs.original_filename, designs.created_at, users.name AS created_by_name
       FROM designs
       JOIN users ON users.id = designs.created_by
      ORDER BY designs.created_at DESC`,
  );
  response.json({
    designs: rows.map((row) => ({
      id: row.id,
      code: row.design_code,
      stitches: row.total_stitches,
      tier: "Server",
      file: row.image_path,
      name: row.original_filename,
      mirror: false,
      custom: true,
      server: true,
      createdAt: row.created_at,
      createdBy: row.created_by_name,
    })),
  });
});

app.get("/api/real-designs", async (_request, response) => {
  const imagePattern = /\.(?:png|jpe?g|webp|gif)$/i;
  const files = await fs.promises.readdir(realDesignDir).catch(() => []);
  const designs = files
    .filter((file) => imagePattern.test(file))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((file) => {
      const code = path.basename(file, path.extname(file));
      return {
        code,
        file: `/100/${file}`,
        name: file,
        folder: "100",
      };
    });
  response.json({ designs });
});

app.get("/api/design-folder", async (_request, response) => {
  const extractedCatalog = path.join(rootDir, "assets", "design-folder-data.json");
  if (fs.existsSync(extractedCatalog)) {
    const records = JSON.parse(await fs.promises.readFile(extractedCatalog, "utf8"));
    response.json({ designs: records });
    return;
  }

  const allowedPattern = /\.(?:pdf|png|jpe?g|webp|gif)$/i;
  async function walk(directory) {
    const entries = await fs.promises.readdir(directory, { withFileTypes: true }).catch(() => []);
    const results = [];
    for (const entry of entries) {
      const absolutePath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        results.push(...(await walk(absolutePath)));
        continue;
      }
      if (!entry.isFile() || !allowedPattern.test(entry.name)) continue;
      const relative = path.relative(designFolderDir, absolutePath).replace(/\\/g, "/");
      const folder = path.dirname(relative) === "." ? "Design" : path.dirname(relative);
      const extension = path.extname(entry.name).replace(/^\./, "").toUpperCase();
      results.push({
        code: path.basename(entry.name, path.extname(entry.name)),
        name: entry.name,
        folder,
        type: extension,
        file: `/Design/${relative}`,
      });
    }
    return results;
  }
  const designs = (await walk(designFolderDir)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  response.json({ designs });
});

function runDesignExtraction() {
  return new Promise((resolve, reject) => {
    const pythonPath =
      process.env.PDF_EXTRACT_PYTHON ||
      path.join(process.env.USERPROFILE || "", ".cache", "codex-runtimes", "codex-primary-runtime", "dependencies", "python", "python.exe");
    const pyDeps = path.join(rootDir, ".codex-pydeps");
    const child = spawn(pythonPath, [path.join(rootDir, "scripts", "extract-design-pdfs.py")], {
      cwd: rootDir,
      env: { ...process.env, PYTHONPATH: pyDeps },
      windowsHide: true,
    });
    let output = "";
    let errorOutput = "";
    child.stdout.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      errorOutput += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve(output.trim());
        return;
      }
      reject(new Error(errorOutput.trim() || `PDF extraction failed with code ${code}.`));
    });
  });
}

app.post("/api/design-folder", uploadLimiter, authRequired, adminRequired, pdfUpload.single("pdf"), async (request, response) => {
  const category = safeCategoryName(request.body.category);
  if (!category) {
    response.status(400).json({ error: "Category is required." });
    return;
  }
  if (!request.file) {
    response.status(400).json({ error: "PDF file is required." });
    return;
  }

  const categoryDir = path.resolve(designFolderDir, category);
  if (!categoryDir.startsWith(designFolderDir)) {
    response.status(400).json({ error: "Invalid category." });
    return;
  }
  await fs.promises.mkdir(categoryDir, { recursive: true });

  const originalBase = safeFileName(path.basename(request.file.originalname, path.extname(request.file.originalname))) || "design";
  let target = path.join(categoryDir, `${originalBase}.pdf`);
  let suffix = 2;
  while (fs.existsSync(target)) {
    target = path.join(categoryDir, `${originalBase}-${suffix}.pdf`);
    suffix += 1;
  }
  await fs.promises.rename(request.file.path, target);

  try {
    const message = await runDesignExtraction();
    const records = JSON.parse(await fs.promises.readFile(path.join(rootDir, "assets", "design-folder-data.json"), "utf8"));
    response.status(201).json({ ok: true, message, designs: records });
  } catch (error) {
    response.status(500).json({ error: "PDF saved, but extraction failed. Run scripts/extract-design-pdfs.py manually.", detail: error.message });
  }
});

app.post("/api/real-designs", uploadLimiter, authRequired, adminRequired, realDesignUpload.single("image"), async (request, response) => {
  const designCode = safeRealDesignCode(request.body.designCode);
  if (!designCode) {
    response.status(400).json({ error: "Design code is required." });
    return;
  }
  if (!request.file) {
    response.status(400).json({ error: "Real design image is required." });
    return;
  }
  response.status(201).json({
    design: {
      code: path.basename(request.file.filename, path.extname(request.file.filename)),
      file: `/100/${request.file.filename}`,
      name: request.file.filename,
      folder: "100",
    },
  });
});

app.put("/api/real-designs", uploadLimiter, authRequired, adminRequired, realDesignUpload.single("image"), async (request, response) => {
  const current = resolveRealDesignFile(request.body.currentFile);
  const designCode = safeRealDesignCode(request.body.designCode);
  if (!current || !designCode) {
    response.status(400).json({ error: "Current file and design code are required." });
    return;
  }
  if (!fs.existsSync(current.absolutePath)) {
    response.status(404).json({ error: "Real design not found." });
    return;
  }

  let finalName;
  if (request.file) {
    finalName = request.file.filename;
    if (current.absolutePath !== request.file.path) {
      await fs.promises.unlink(current.absolutePath).catch(() => {});
    }
  } else {
    const extension = path.extname(current.base) || ".jpg";
    finalName = `${designCode}${extension}`;
    const target = path.join(realDesignDir, finalName);
    if (target !== current.absolutePath) {
      if (fs.existsSync(target)) {
        response.status(409).json({ error: "A real design with that filename already exists." });
        return;
      }
      await fs.promises.rename(current.absolutePath, target);
    }
  }

  response.json({
    design: {
      code: path.basename(finalName, path.extname(finalName)),
      file: `/100/${finalName}`,
      name: finalName,
      folder: "100",
    },
  });
});

app.delete("/api/real-designs", authRequired, adminRequired, async (request, response) => {
  const target = resolveRealDesignFile(request.body.file);
  if (!target) {
    response.status(400).json({ error: "Real design file is required." });
    return;
  }
  if (!fs.existsSync(target.absolutePath)) {
    response.status(404).json({ error: "Real design not found." });
    return;
  }
  await fs.promises.unlink(target.absolutePath);
  response.json({ ok: true });
});

app.post("/api/designs", uploadLimiter, authRequired, adminRequired, upload.single("image"), async (request, response) => {
  const designCode = String(request.body.designCode || "").trim().toUpperCase();
  const totalStitches = Number(String(request.body.totalStitches || "").replace(/,/g, ""));
  if (!designCode || !Number.isInteger(totalStitches) || totalStitches <= 0) {
    response.status(400).json({ error: "Design code and valid total stitches are required." });
    return;
  }
  if (!request.file) {
    response.status(400).json({ error: "Design image is required." });
    return;
  }

  const imagePath = `/uploads/designs/${request.file.filename}`;
  const [result] = await pool.execute(
    "INSERT INTO designs (design_code, total_stitches, image_path, original_filename, created_by) VALUES (?, ?, ?, ?, ?)",
    [designCode, totalStitches, imagePath, request.file.originalname, request.user.sub],
  );

  response.status(201).json({
    design: {
      id: result.insertId,
      code: designCode,
      stitches: totalStitches,
      tier: "Server",
      file: imagePath,
      name: request.file.originalname,
      mirror: false,
      custom: true,
      server: true,
      createdBy: request.user.name,
    },
  });
});

function designResponse(row) {
  return {
    id: row.id,
    code: row.design_code,
    stitches: Number(row.total_stitches),
    tier: "Server",
    file: row.image_path,
    name: row.original_filename,
    mirror: false,
    custom: true,
    server: true,
  };
}

async function readCatalogDesigns() {
  const dataPath = path.join(rootDir, "assets", "design-data.js");
  const source = await fs.promises.readFile(dataPath, "utf8");
  const jsonText = source.replace(/^window\.STITCH_DESIGNS\s*=\s*/, "").replace(/;\s*$/, "");
  return { dataPath, designs: JSON.parse(jsonText) };
}

async function writeCatalogDesigns(dataPath, designs) {
  await fs.promises.writeFile(dataPath, `window.STITCH_DESIGNS = ${JSON.stringify(designs)};`);
}

app.put("/api/designs/:id", uploadLimiter, authRequired, adminRequired, upload.single("image"), async (request, response) => {
  const designCode = String(request.body.designCode || "").trim().toUpperCase();
  const totalStitches = Number(String(request.body.totalStitches || "").replace(/,/g, ""));
  if (!designCode || !Number.isInteger(totalStitches) || totalStitches <= 0) {
    response.status(400).json({ error: "Design code and valid total stitches are required." });
    return;
  }

  const [existingRows] = await pool.execute("SELECT * FROM designs WHERE id = ? LIMIT 1", [request.params.id]);
  if (!existingRows[0]) {
    response.status(404).json({ error: "Design not found." });
    return;
  }

  let imagePath = existingRows[0].image_path;
  let originalFilename = existingRows[0].original_filename;
  if (request.file) {
    imagePath = `/uploads/designs/${request.file.filename}`;
    originalFilename = request.file.originalname;
    const oldPath = path.join(rootDir, String(existingRows[0].image_path).replace(/^\//, ""));
    if (oldPath.startsWith(uploadsDir)) fs.promises.unlink(oldPath).catch(() => {});
  }

  await pool.execute(
    "UPDATE designs SET design_code = ?, total_stitches = ?, image_path = ?, original_filename = ? WHERE id = ?",
    [designCode, totalStitches, imagePath, originalFilename, request.params.id],
  );
  response.json({
    design: designResponse({
      id: Number(request.params.id),
      design_code: designCode,
      total_stitches: totalStitches,
      image_path: imagePath,
      original_filename: originalFilename,
    }),
  });
});

app.delete("/api/designs/:id", authRequired, adminRequired, async (request, response) => {
  const [rows] = await pool.execute("SELECT image_path FROM designs WHERE id = ? LIMIT 1", [request.params.id]);
  if (!rows[0]) {
    response.status(404).json({ error: "Design not found." });
    return;
  }
  await pool.execute("DELETE FROM designs WHERE id = ?", [request.params.id]);
  const imagePath = String(rows[0].image_path || "");
  if (imagePath.startsWith("/uploads/designs/")) {
    const absolutePath = path.join(rootDir, imagePath.replace(/^\//, ""));
    if (absolutePath.startsWith(uploadsDir)) fs.promises.unlink(absolutePath).catch(() => {});
  }
  response.json({ ok: true });
});

app.put("/api/catalog-designs", authRequired, adminRequired, async (request, response) => {
  const file = String(request.body.file || "").replace(/^\/+/, "");
  const designCode = String(request.body.designCode || "").trim().toUpperCase();
  const totalStitches = Number(String(request.body.totalStitches || "").replace(/,/g, ""));
  if (!file.startsWith("designs/") || !designCode || !Number.isInteger(totalStitches) || totalStitches <= 0) {
    response.status(400).json({
      error: `Valid catalog file, design code, and stitches are required. Received file="${file}", code="${designCode}", stitches="${request.body.totalStitches || ""}".`,
    });
    return;
  }
  const { dataPath, designs } = await readCatalogDesigns();
  const design = designs.find((item) => item.file === file);
  if (!design) {
    response.status(404).json({ error: "Catalog design not found." });
    return;
  }
  design.code = designCode;
  design.stitches = totalStitches;
  design.name = `${designCode}-${totalStitches}`;
  await writeCatalogDesigns(dataPath, designs);
  response.json({ design });
});

app.delete("/api/catalog-designs", authRequired, adminRequired, async (request, response) => {
  const file = String(request.body.file || "").replace(/^\/+/, "");
  if (!file.startsWith("designs/")) {
    response.status(400).json({ error: "Invalid catalog file." });
    return;
  }
  const absolutePath = path.resolve(rootDir, file);
  const designsRoot = path.resolve(rootDir, "designs");
  if (!absolutePath.startsWith(designsRoot)) {
    response.status(400).json({ error: "Invalid catalog path." });
    return;
  }
  const { dataPath, designs } = await readCatalogDesigns();
  await fs.promises.unlink(absolutePath).catch(() => {});
  await writeCatalogDesigns(
    dataPath,
    designs.filter((item) => item.file !== file),
  );
  response.json({ ok: true });
});

function expenseFromRow(row) {
  return {
    id: row.id,
    expenseName: row.expense_name,
    blouseType: row.blouse_type || "Work Blouse",
    category: row.category,
    expenseDate: row.expense_date,
    cost: Number(row.cost),
    notes: row.notes || "",
    createdAt: row.created_at,
    createdBy: row.created_by_name,
  };
}

app.get("/api/expenses", authRequired, adminRequired, async (_request, response) => {
  const [rows] = await pool.execute(
    `SELECT expenses.*, users.name AS created_by_name
       FROM expenses
       JOIN users ON users.id = expenses.created_by
      ORDER BY expenses.expense_date DESC, expenses.created_at DESC`,
  );
  response.json({ expenses: rows.map(expenseFromRow) });
});

app.post("/api/expenses", authRequired, adminRequired, async (request, response) => {
  const expenseName = String(request.body.expenseName || "").trim();
  const blouseType = String(request.body.blouseType || "Work Blouse").trim();
  const category = String(request.body.category || "").trim();
  const expenseDate = String(request.body.expenseDate || "").trim();
  const cost = Number(request.body.cost || 0);

  if (!expenseName || !blouseType || !category || !expenseDate || !Number.isFinite(cost) || cost <= 0) {
    response.status(400).json({ error: "Expense name, blouse type, category, date, and valid cost are required." });
    return;
  }

  const [result] = await pool.execute(
    "INSERT INTO expenses (expense_name, blouse_type, category, expense_date, cost, notes, created_by) VALUES (?, ?, ?, ?, ?, '', ?)",
    [expenseName, blouseType, category, expenseDate, cost, request.user.sub],
  );

  response.status(201).json({
    expense: {
      id: result.insertId,
      expenseName,
      blouseType,
      category,
      expenseDate,
      cost,
      notes: "",
      createdBy: request.user.name,
    },
  });
});

app.put("/api/expenses/:id", authRequired, adminRequired, async (request, response) => {
  const expenseName = String(request.body.expenseName || "").trim();
  const blouseType = String(request.body.blouseType || "Work Blouse").trim();
  const category = String(request.body.category || "").trim();
  const expenseDate = String(request.body.expenseDate || "").trim();
  const cost = Number(request.body.cost || 0);

  if (!expenseName || !blouseType || !category || !expenseDate || !Number.isFinite(cost) || cost <= 0) {
    response.status(400).json({ error: "Expense name, blouse type, category, date, and valid cost are required." });
    return;
  }

  const [result] = await pool.execute(
    "UPDATE expenses SET expense_name = ?, blouse_type = ?, category = ?, expense_date = ?, cost = ?, notes = '' WHERE id = ?",
    [expenseName, blouseType, category, expenseDate, cost, request.params.id],
  );
  if (!result.affectedRows) {
    response.status(404).json({ error: "Expense not found." });
    return;
  }

  const [rows] = await pool.execute(
    `SELECT expenses.*, users.name AS created_by_name
       FROM expenses
       JOIN users ON users.id = expenses.created_by
      WHERE expenses.id = ?
      LIMIT 1`,
    [request.params.id],
  );
  response.json({ expense: expenseFromRow(rows[0]) });
});

app.delete("/api/expenses/:id", authRequired, adminRequired, async (request, response) => {
  const [result] = await pool.execute("DELETE FROM expenses WHERE id = ?", [request.params.id]);
  if (!result.affectedRows) {
    response.status(404).json({ error: "Expense not found." });
    return;
  }
  response.json({ ok: true });
});

function orderFromRow(row) {
  const rate = Number(row.rate || 0);
  const stitchingCost = Number(row.stitching_cost || 0);
  const advancePayment = Number(row.advance_payment || 0);
  const storedBalance = Number(row.balance_payment || 0);
  return {
    id: row.id,
    customerName: row.customer_name,
    phoneNumber: row.phone_number || "",
    blouseType: row.blouse_type || "Work",
    designName: row.design_name,
    designCode: row.design_code || "",
    rate,
    stitchingCost,
    orderDate: row.order_date,
    deliveryDate: row.delivery_date,
    advancePayment,
    balancePayment: storedBalance || Math.max(0, rate + stitchingCost - advancePayment),
    designImage: row.design_image_path || "",
    originalFilename: row.original_filename || "",
    notes: row.notes || "",
    status: row.status,
    createdAt: row.created_at,
    createdBy: row.created_by_name,
  };
}

app.get("/api/orders", authRequired, adminRequired, async (_request, response) => {
  const [rows] = await pool.execute(
    `SELECT orders.*, users.name AS created_by_name
       FROM orders
       JOIN users ON users.id = orders.created_by
      ORDER BY orders.created_at DESC`,
  );
  response.json({ orders: rows.map(orderFromRow) });
});

app.get("/api/orders/:id", authRequired, adminRequired, async (request, response) => {
  const [rows] = await pool.execute(
    `SELECT orders.*, users.name AS created_by_name
       FROM orders
       JOIN users ON users.id = orders.created_by
      WHERE orders.id = ?
      LIMIT 1`,
    [request.params.id],
  );
  if (!rows[0]) {
    response.status(404).json({ error: "Order not found." });
    return;
  }
  response.json({ order: orderFromRow(rows[0]) });
});

app.post("/api/orders", authRequired, adminRequired, async (request, response) => {
  const customerName = String(request.body.customerName || "").trim();
  const phoneNumber = String(request.body.phoneNumber || "").trim();
  const blouseType = request.body.blouseType === "Normal" ? "Normal" : "Work";
  const designCode = blouseType === "Work" ? String(request.body.designCode || "").trim().toUpperCase() : "";
  const designName = blouseType === "Work" ? designCode : "Normal Blouse";
  const designImagePath = blouseType === "Work" ? String(request.body.designImagePath || "").trim() : "";
  const rate = Number(request.body.rate || 0);
  const stitchingCost = blouseType === "Work" ? Number(request.body.stitchingCost || 0) : 0;
  const advancePayment = Number(request.body.advancePayment || 0);
  const balancePayment = Math.max(0, rate + stitchingCost - advancePayment);
  const orderDate = String(request.body.orderDate || "").trim();
  const deliveryDate = String(request.body.deliveryDate || "").trim();
  const notes = "";
  const status = String(request.body.status || "Pending");

  if (!customerName || !orderDate || !deliveryDate) {
    response.status(400).json({ error: "Customer, order date, and delivery date are required." });
    return;
  }
  if (blouseType === "Work" && (!designCode || !designImagePath)) {
    response.status(400).json({ error: "Design code must match an image in Design Info." });
    return;
  }

  const [result] = await pool.execute(
    `INSERT INTO orders
      (customer_name, phone_number, blouse_type, design_name, design_code, rate, stitching_cost, order_date, delivery_date, advance_payment, balance_payment,
       design_image_path, original_filename, notes, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      customerName,
      phoneNumber,
      blouseType,
      designName,
      designCode,
      rate,
      stitchingCost,
      orderDate,
      deliveryDate,
      advancePayment,
      balancePayment,
      designImagePath,
      designCode ? `${designCode}.catalog` : "",
      notes,
      status,
      request.user.sub,
    ],
  );

  response.status(201).json({
    order: {
      id: result.insertId,
      customerName,
      phoneNumber,
      blouseType,
      designName,
      designCode,
      rate,
      stitchingCost,
      orderDate,
      deliveryDate,
      advancePayment,
      balancePayment,
      designImage: designImagePath,
      originalFilename: designCode ? `${designCode}.catalog` : "",
      notes,
      status,
      createdBy: request.user.name,
    },
  });
});

app.put("/api/orders/:id", authRequired, adminRequired, async (request, response) => {
  const customerName = String(request.body.customerName || "").trim();
  const phoneNumber = String(request.body.phoneNumber || "").trim();
  const blouseType = request.body.blouseType === "Normal" ? "Normal" : "Work";
  const designCode = blouseType === "Work" ? String(request.body.designCode || "").trim().toUpperCase() : "";
  const designName = blouseType === "Work" ? designCode : "Normal Blouse";
  const designImagePath = blouseType === "Work" ? String(request.body.designImagePath || "").trim() : "";
  const rate = Number(request.body.rate || 0);
  const stitchingCost = blouseType === "Work" ? Number(request.body.stitchingCost || 0) : 0;
  const advancePayment = Number(request.body.advancePayment || 0);
  const balancePayment = Math.max(0, rate + stitchingCost - advancePayment);
  const orderDate = String(request.body.orderDate || "").trim();
  const deliveryDate = String(request.body.deliveryDate || "").trim();
  const status = String(request.body.status || "Pending");

  if (!customerName || !orderDate || !deliveryDate || (blouseType === "Work" && (!designCode || !designImagePath))) {
    response.status(400).json({ error: "Customer, dates, and matching design image for work blouses are required." });
    return;
  }

  const [result] = await pool.execute(
    `UPDATE orders
        SET customer_name = ?, phone_number = ?, blouse_type = ?, design_name = ?, design_code = ?, rate = ?, stitching_cost = ?, order_date = ?, delivery_date = ?,
            advance_payment = ?, balance_payment = ?, design_image_path = ?, original_filename = ?, notes = '', status = ?
      WHERE id = ?`,
    [
      customerName,
      phoneNumber,
      blouseType,
      designName,
      designCode,
      rate,
      stitchingCost,
      orderDate,
      deliveryDate,
      advancePayment,
      balancePayment,
      designImagePath,
      designCode ? `${designCode}.catalog` : "",
      status,
      request.params.id,
    ],
  );

  if (!result.affectedRows) {
    response.status(404).json({ error: "Order not found." });
    return;
  }

  const [rows] = await pool.execute(
    `SELECT orders.*, users.name AS created_by_name
       FROM orders
       JOIN users ON users.id = orders.created_by
      WHERE orders.id = ?
      LIMIT 1`,
    [request.params.id],
  );
  response.json({ order: orderFromRow(rows[0]) });
});

app.use((error, request, response, _next) => {
  console.error(error);
  if (error instanceof multer.MulterError || /uploads? are allowed|File too large|Only PDF/i.test(error.message || "")) {
    response.status(400).json({ error: `Invalid upload. Use an allowed file type within the size limit. PDFs can be up to ${pdfUploadLimitMb}MB.` });
    return;
  }
  if (error instanceof SyntaxError && request.is("application/json")) {
    response.status(400).json({ error: "Invalid JSON request body." });
    return;
  }
  if (/CORS/i.test(error.message || "")) {
    response.status(403).json({ error: "Origin is not allowed." });
    return;
  }
  response.status(500).json({ error: "Something went wrong." });
});

app.listen(port, () => {
  console.log(`Stitch server running at http://127.0.0.1:${port}`);
});
