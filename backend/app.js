import express from "express";
import cors from "cors";
import path from "node:path";
import foodRouter from "./routes/foodRoute.js";
import userRouter from "./routes/userRoute.js";
import cartRouter from "./routes/cartRoute.js";
import orderRouter from "./routes/orderRoute.js";
import { stripeWebhook } from "./controllers/orderControllers.js";
export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Referrer-Policy", "no-referrer");
    next();
  });
  const origins = (
    process.env.ALLOWED_ORIGINS || "http://localhost:5173,http://localhost:5174"
  ).split(",");
  app.use(
    cors({
      origin(origin, cb) {
        if (!origin || origins.includes(origin)) cb(null, true);
        else
          cb(Object.assign(new Error("Origin not allowed"), { status: 403 }));
      },
    }),
  );
  // Signature verification must receive the original bytes, before express.json().
  app.post(
    "/api/payments/stripe/webhook",
    express.raw({ type: "application/json", limit: "256kb" }),
    stripeWebhook,
  );
  app.use(express.json({ limit: "100kb" }));
  app.use("/api/food", foodRouter);
  app.use(
    "/images",
    express.static(path.resolve(process.env.UPLOAD_DIR || "uploads"), {
      dotfiles: "deny",
    }),
  );
  app.use("/api/user", userRouter);
  app.use("/api/cart", cartRouter);
  app.use("/api/order", orderRouter);
  app.get("/", (_req, res) =>
    res.json({
      success: true,
      service: "food-delivery",
      paymentMode: process.env.PAYMENT_MODE === "demo" ? "demo" : "stripe-test",
    }),
  );
  app.use((_req, res) =>
    res.status(404).json({ success: false, message: "Not found" }),
  );
  app.use((error, _req, res, _next) =>
    res
      .status(error.code === "LIMIT_FILE_SIZE" ? 413 : error.status || 400)
      .json({
        success: false,
        message:
          error.code === "LIMIT_FILE_SIZE"
            ? "Image limit is 2 MB"
            : error.status === 403
              ? "Origin not allowed"
              : "Invalid request",
      }),
  );
  return app;
}
