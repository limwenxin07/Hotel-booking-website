// ⚠️ INTENTIONALLY VULNERABLE – FOR LOCAL SECURITY TRAINING ONLY.
// Run on localhost. NEVER deploy to the internet.
const express = require("express");
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const app = express();
app.disable("x-powered-by"); // hides the X-Powered-By header
const db = new DatabaseSync(":memory:"); // in-memory only, nothing saved

db.exec(`
 CREATE TABLE users(id INTEGER PRIMARY KEY, username TEXT, password TEXT, role TEXT);
 INSERT INTO users(username,password,role) VALUES ('admin','admin123','admin'),('guest','guest','user');
 CREATE TABLE rooms(id INTEGER PRIMARY KEY, name TEXT, price INTEGER);
 INSERT INTO rooms(name,price) VALUES ('Deluxe Room',180),('Executive Suite',320),('Presidential Suite',550);
 CREATE TABLE bookings(id INTEGER PRIMARY KEY, customer TEXT, email TEXT, room TEXT);
 INSERT INTO bookings(customer,email,room) VALUES ('Ali','ali@example.com','Deluxe Room'),('Mei','mei@example.com','Executive Suite');
`);

// Basic security headers (removes ZAP's CSP / clickjacking / CORS findings).
// The vulnerable endpoints below are left untouched on purpose.
app.use((req, res, next) => {
  res.setHeader("Content-Security-Policy",
    "default-src 'self'; " +
    "script-src 'self'; " +
    "style-src 'self'; " +
    "img-src 'self' data: https://images.unsplash.com; " +
    "object-src 'none'; base-uri 'self'; " +
    "form-action 'self'; frame-ancestors 'none'");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "geolocation=(), camera=(), microphone=()");
  next();
});
// No CORS headers at all = same-origin only (fixes "Cross-Domain Misconfiguration")
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// 1) Reflected XSS – input echoed without encoding
app.get("/search", (req, res) => {
  const q = req.query.q || "";
  res.send(`<html><body><h2>Search results for: ${q}</h2><a href="/">Back</a></body></html>`);
});

// 2) SQL Injection – string concatenation (error messages shown too)
app.get("/rooms/find", (req, res) => {
  const name = req.query.name || "";
  try {
    const rows = db.prepare("SELECT * FROM rooms WHERE name LIKE '%" + name + "%'").all();
    res.json(rows);
  } catch (e) {
    res.status(500).send("SQL error: " + e.message + "\n" + e.stack);
  }
});

// 3) Authentication weaknesses – SQLi login, plain-text passwords,
//    predictable cookie, no HttpOnly/Secure/SameSite, no rate limiting
app.get("/login", (req, res) => {
  res.send(`<form method="POST" action="/login">
    <input name="username" placeholder="username"><input name="password" type="password">
    <button>Login</button></form>`);
});
app.post("/login", (req, res) => {
  const { username, password } = req.body;
  try {
    const user = db.prepare(
      `SELECT * FROM users WHERE username='${username}' AND password='${password}'`
    ).get();
    if (user) {
      res.setHeader("Set-Cookie", `role=${user.role}; Path=/`);
      return res.send("Welcome " + user.username);
    }
    res.status(401).send("Invalid credentials for user: " + username);
  } catch (e) {
    res.status(500).send("SQL error: " + e.message);
  }
});

// 4) Broken access control – no auth check + IDOR
app.get("/admin/bookings", (req, res) => {
  res.json(db.prepare("SELECT * FROM bookings").all());
});
app.get("/api/booking/:id", (req, res) => {
  res.json(db.prepare("SELECT * FROM bookings WHERE id = ?").get(req.params.id));
});

// 5) Path traversal – user path joined directly
app.get("/file", (req, res) => {
  const name = req.query.name || "terms.txt";
  try {
    res.type("text/plain").send(fs.readFileSync(path.join(__dirname, "docs", name), "utf8"));
  } catch (e) {
    res.status(404).send("Cannot read: " + e.message);
  }
});

// 6) SSRF – server fetches any URL the user gives
app.get("/fetch", async (req, res) => {
  try {
    const r = await fetch(req.query.url);
    res.send(await r.text());
  } catch (e) {
    res.status(500).send("Fetch failed: " + e.message);
  }
});

// 404 handler so that unknown URLs (e.g. /robots.txt) also carry our security headers
app.use((req, res) => res.status(404).type("text/plain").send("Not found"));

// Misconfiguration: stack traces leaked
app.use((err, req, res, next) => res.status(500).send(err.stack));

app.listen(3000, () => console.log("Vulnerable lab running at http://localhost:3000"));
