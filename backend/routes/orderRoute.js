import express from "express";
import auth, { requireAdmin } from "../middleware/auth.js";
import {
  placeOrder,
  verifyOrder,
  userOrders,
  listOrders,
  updateStatus,
} from "../controllers/orderControllers.js";
const router = express.Router();
router.post("/place", auth, placeOrder);
router.post("/verify", auth, verifyOrder);
router.post("/userorders", auth, userOrders);
router.get("/list", auth, requireAdmin, listOrders);
router.post("/status", auth, requireAdmin, updateStatus);
export default router;
