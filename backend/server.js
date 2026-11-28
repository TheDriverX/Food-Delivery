import "dotenv/config";
import { connectDB } from "./config/db.js";
import { createApp } from "./app.js";
const port = Number(process.env.PORT || 4000);
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
  throw Error("JWT_SECRET must contain at least 32 characters");
if (!["demo", "stripe"].includes(process.env.PAYMENT_MODE))
  throw Error("Set PAYMENT_MODE to demo or stripe");
await connectDB();
createApp().listen(port, "127.0.0.1", () =>
  console.log(`Local API: http://localhost:${port}`),
);
