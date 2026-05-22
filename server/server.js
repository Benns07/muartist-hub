const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = "muartist_hub_school_demo_secret";
const dbPath = path.join(__dirname, "..", "data", "db.json");

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

function readDB() {
  return JSON.parse(fs.readFileSync(dbPath, "utf8"));
}
function writeDB(db) {
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
}
function tokenFor(user) {
  return jwt.sign({
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email || "",
    role: user.role,
    artistId: user.artistId || null
  }, JWT_SECRET, { expiresIn: "8h" });
}
function auth(roles = []) {
  return (req, res, next) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: "Please login first." });

    try {
      const user = jwt.verify(token, JWT_SECRET);
      if (roles.length && !roles.includes(user.role)) {
        return res.status(403).json({ message: "Access denied for this role." });
      }
      req.user = user;
      next();
    } catch {
      res.status(401).json({ message: "Invalid or expired login. Please login again." });
    }
  };
}

app.post("/api/auth/register", (req, res) => {
  const { name, email, username, password } = req.body;
  const db = readDB();

  if (!name || !email || !username || !password) {
    return res.status(400).json({ message: "Please complete all fields." });
  }

  const exists = db.users.some(u =>
    u.username.toLowerCase() === username.toLowerCase() ||
    String(u.email || "").toLowerCase() === email.toLowerCase()
  );
  if (exists) return res.status(409).json({ message: "Username or email already exists." });

  const user = {
    id: "user_" + Date.now(),
    name,
    email,
    username,
    role: "client",
    passwordHash: bcrypt.hashSync(password, 10)
  };

  db.users.push(user);
  writeDB(db);

  res.status(201).json({ message: "Client account created." });
});

app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body;
  const db = readDB();
  const key = String(username || "").toLowerCase();

  const user = db.users.find(u =>
    u.username.toLowerCase() === key ||
    String(u.email || "").toLowerCase() === key
  );

  if (!user || !(bcrypt.compareSync(String(password || ""), user.passwordHash) || user.passwordPlain === String(password || ""))) {
    return res.status(401).json({ message: "Invalid username/email or password." });
  }

  const safeUser = {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email || "",
    role: user.role,
    artistId: user.artistId || null
  };

  res.json({ token: tokenFor(user), user: safeUser });
});

app.get("/api/services", (req, res) => res.json(readDB().services));

app.get("/api/artists", (req, res) => {
  const artists = readDB().artists.map(a => ({
    id: a.id, name: a.name, role: a.role, avatar: a.avatar,
    specs: a.specs, start: a.start, end: a.end, pct: a.pct, quote: a.quote
  }));
  res.json(artists);
});

app.get("/api/slots", (req, res) => {
  const { artistId, svcId, date } = req.query;
  const db = readDB();
  const artist = db.artists.find(a => a.id === artistId);
  const service = db.services.find(s => s.id === svcId);
  if (!artist || !service || !date) {
    return res.status(400).json({ message: "artistId, svcId, and date are required." });
  }

  const toMins = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const toStr = m => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");

  const booked = db.appointments
    .filter(a => a.artistId === artistId && a.date === date && a.status !== "cancelled")
    .map(a => ({ s: toMins(a.start), e: toMins(a.end) }));

  const slots = [];
  for (let t = artist.start * 60; t + service.dur <= artist.end * 60; t += 30) {
    const taken = booked.some(r => t < r.e && t + service.dur > r.s);
    slots.push({ time: toStr(t), taken });
  }

  res.json(slots);
});

app.get("/api/client/appointments", auth(["client"]), (req, res) => {
  const db = readDB();
  res.json(db.appointments.filter(a => a.clientId === req.user.id));
});

app.post("/api/appointments", auth(["client"]), (req, res) => {
  const db = readDB();
  const { name, phone, email, event, notes, svcId, artistId, date, start } = req.body;

  if (!name || !phone || !svcId || !artistId || !date || !start) {
    return res.status(400).json({ message: "Please complete booking details." });
  }

  const service = db.services.find(s => s.id === svcId);
  const artist = db.artists.find(a => a.id === artistId);
  if (!service || !artist) return res.status(400).json({ message: "Invalid service or artist." });

  const toMins = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const toStr = m => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const end = toStr(toMins(start) + service.dur);

  const conflict = db.appointments.some(a =>
    a.artistId === artistId &&
    a.date === date &&
    a.status !== "cancelled" &&
    toMins(start) < toMins(a.end) &&
    toMins(end) > toMins(a.start)
  );

  if (conflict) return res.status(409).json({ message: "That slot is already booked." });

  const appointment = {
    id: "appt_" + Date.now(),
    clientId: req.user.id,
    name, phone, email: email || "", event: event || "", notes: notes || "",
    svcId, artistId, date, start, end,
    status: "confirmed",
    createdAt: new Date().toISOString()
  };

  db.appointments.unshift(appointment);
  writeDB(db);
  res.status(201).json(appointment);
});

app.get("/api/admin/appointments", auth(["admin"]), (req, res) => {
  res.json(readDB().appointments);
});

app.patch("/api/appointments/:id/status", auth(["admin", "artist"]), (req, res) => {
  const db = readDB();
  const appt = db.appointments.find(a => a.id === req.params.id);
  if (!appt) return res.status(404).json({ message: "Appointment not found." });

  if (req.user.role === "artist" && appt.artistId !== req.user.artistId) {
    return res.status(403).json({ message: "Artists can only update assigned appointments." });
  }

  appt.status = req.body.status || appt.status;
  writeDB(db);
  res.json(appt);
});

app.delete("/api/appointments/:id", auth(["admin"]), (req, res) => {
  const db = readDB();
  db.appointments = db.appointments.filter(a => a.id !== req.params.id);
  writeDB(db);
  res.json({ message: "Appointment deleted." });
});

app.get("/api/artist/dashboard", auth(["artist"]), (req, res) => {
  const db = readDB();
  const artist = db.artists.find(a => a.id === req.user.artistId);
  const appointments = db.appointments.filter(a => a.artistId === req.user.artistId);
  const completed = appointments.filter(a => a.status === "completed");
  const gross = completed.reduce((sum, a) => {
    const svc = db.services.find(s => s.id === a.svcId);
    return sum + (svc ? svc.price : 0);
  }, 0);

  res.json({
    artist,
    appointments,
    stats: {
      total: appointments.length,
      completed: completed.length,
      gross,
      earnings: Math.round(gross * (artist.pct / 100)),
      studio: Math.round(gross * ((100 - artist.pct) / 100))
    }
  });
});

app.get("/api/admin/dashboard", auth(["admin"]), (req, res) => {
  const db = readDB();
  const completed = db.appointments.filter(a => a.status === "completed");

  const gross = completed.reduce((sum, a) => {
    const svc = db.services.find(s => s.id === a.svcId);
    return sum + (svc ? svc.price : 0);
  }, 0);

  const artists = db.artists.map(artist => {
    const jobs = completed.filter(a => a.artistId === artist.id);
    const agross = jobs.reduce((sum, a) => {
      const svc = db.services.find(s => s.id === a.svcId);
      return sum + (svc ? svc.price : 0);
    }, 0);
    return {
      artist,
      jobs: jobs.length,
      gross: agross,
      earnings: Math.round(agross * (artist.pct / 100)),
      studio: Math.round(agross * ((100 - artist.pct) / 100))
    };
  });

  res.json({
    stats: {
      totalAppointments: db.appointments.length,
      confirmed: db.appointments.filter(a => a.status === "confirmed").length,
      completed: completed.length,
      gross
    },
    artists,
    appointments: db.appointments
  });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`MUArtist Hub server running on http://localhost:${PORT}`);
});