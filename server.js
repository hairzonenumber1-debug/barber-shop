// This backend provides booking APIs using Express + MongoDB (Mongoose).
// Features:
// 1) POST /api/bookings -> saves booking to MongoDB
//    - Prevents duplicates: same date + time cannot be booked twice (409 Conflict)
// 2) GET /api/bookings?date=YYYY-MM-DD -> returns bookings for a date
// 3) GET /api/schedule -> returns schedule configuration for frontend

import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();

const app = express();
app.use(express.json());

// CORS: allow your frontend origin to call backend
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "*",
  })
);

// ---------- MongoDB Connection ----------
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;

if (!MONGO_URI) {
  console.error("❌ Missing MONGO_URI in backend/.env");
  process.exit(1);
}

await mongoose.connect(MONGO_URI);
console.log("✅ Connected to MongoDB");

// ---------- Booking Schema + Model ----------
// This schema enforces unique booking slot using a compound unique index (date + time).
const bookingSchema = new mongoose.Schema(
  {
    date: { type: String, required: true }, // "yyyy-MM-dd"
    time: { type: String, required: true }, // "HH:mm"
    customerName: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, required: true },

    serviceName: { type: String },
    price: { type: Number },
    duration: { type: String },
  },
  { timestamps: true }
);

// Prevent duplicates: same date+time cannot exist twice
bookingSchema.index({ date: 1, time: 1 }, { unique: true });

const Booking = mongoose.model("Booking", bookingSchema);

// ---------- Routes ----------

// Schedule config endpoint (your frontend calls /api/schedule)
app.get("/api/schedule", (req, res) => {
  res.json({
    timezone: "America/Barbados",
    openingHour: 10,
    closingHour: 17,
    slotMinutes: 60,
    holidays: [],
  });
});

// Create booking endpoint (your frontend calls POST /api/bookings)
app.post("/api/bookings", async (req, res) => {
  try {
    const payload = req.body;

    // Basic validation (required fields)
    const requiredFields = ["date", "time", "customerName", "phone", "email"];
    for (const f of requiredFields) {
      if (!payload?.[f]) {
        return res.status(400).json({ message: `Missing field: ${f}` });
      }
    }

    const created = await Booking.create(payload);
    return res.status(201).json(created);
  } catch (err) {
    // Mongo duplicate key error => same date+time already exists
    if (err?.code === 11000) {
      return res.status(409).json({ message: "This slot is already booked." });
    }
    console.error(err);
    return res.status(500).json({ message: "Server error." });
  }
});

// Get bookings (optional) for disabling booked slots in frontend
app.get("/api/bookings", async (req, res) => {
  const { date } = req.query;

  if (!date) {
    const all = await Booking.find().sort({ createdAt: -1 });
    return res.json(all);
  }

  const list = await Booking.find({ date }).sort({ time: 1 });
  return res.json(list);
});

// Health check (optional)
app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`✅ Backend running on http://localhost:${PORT}`);
});
