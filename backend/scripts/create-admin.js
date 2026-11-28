import "dotenv/config";
import mongoose from "mongoose";
import User from "../models/UserModels.js";
import { connectDB } from "../config/db.js";
// Explicit local administrator promotion; no public registration field can grant this role.
const email = process.argv[2]?.trim().toLowerCase();
if (!email || !email.includes("@"))
  throw Error("Usage: npm run create-admin -- account@example.test");
try {
  await connectDB();
  const result = await User.updateOne({ email }, { $set: { role: "admin" } });
  if (!result.matchedCount) throw Error("Register this account first");
  console.log("Administrator role assigned. Sign in again.");
} finally {
  await mongoose.disconnect();
}
