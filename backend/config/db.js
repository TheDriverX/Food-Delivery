import mongoose from "mongoose";
export const connectDB = async () => {
  if (!process.env.DB_CONNECT) throw new Error("DB_CONNECT is required");
  await mongoose.connect(process.env.DB_CONNECT, {
    serverSelectionTimeoutMS: 5000,
  });
  console.log("MongoDB connected");
};
