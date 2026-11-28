import express from "express";
import {
  addFood,
  listFood,
  removeFood,
} from "../controllers/foodControllers.js";
import auth, { requireAdmin } from "../middleware/auth.js";
import { upload } from "../middleware/uploads.js";
const router = express.Router();
router.get("/list", listFood);
router.post("/add", auth, requireAdmin, upload.single("image"), addFood);
router.post("/remove", auth, requireAdmin, removeFood);
export default router;
