import Food from "../models/foodModels.js";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { imageExtension } from "../middleware/uploads.js";
import { text, objectId, fail, HttpError } from "../lib/validation.js";
const directory = () => path.resolve(process.env.UPLOAD_DIR || "uploads");
export const addFood = async (req, res) => {
  let filename;
  try {
    const extension = imageExtension(req.file);
    if (!extension)
      throw new HttpError(400, "A PNG, JPEG, or WebP image is required");
    const name = text(req.body.name, "name", 100),
      description = text(req.body.description, "description", 2000),
      category = text(req.body.category, "category", 80);
    const price = Number(req.body.price);
    if (
      !Number.isFinite(price) ||
      price <= 0 ||
      price > 100000 ||
      Math.abs(price * 100 - Math.round(price * 100)) > 0.00001
    )
      throw new HttpError(400, "Invalid price");
    filename = `${randomUUID()}.${extension}`;
    await mkdir(directory(), { recursive: true });
    await writeFile(path.join(directory(), filename), req.file.buffer, {
      flag: "wx",
      mode: 0o600,
    });
    await new Food({
      name,
      description,
      category,
      price,
      image: filename,
    }).save();
    return res.status(201).json({ success: true, message: "Food added" });
  } catch (e) {
    if (filename)
      await unlink(path.join(directory(), filename)).catch(() => {});
    return fail(res, e);
  }
};
export const listFood = async (_req, res) => {
  try {
    return res.json({ success: true, data: await Food.find({}).limit(500) });
  } catch (e) {
    return fail(res, e);
  }
};
export const removeFood = async (req, res) => {
  try {
    const food = await Food.findByIdAndDelete(objectId(req.body.id));
    if (!food) throw new HttpError(404, "Food not found");
    if (food.image && path.basename(food.image) === food.image)
      await unlink(path.join(directory(), food.image)).catch(() => {});
    return res.json({ success: true, message: "Food removed" });
  } catch (e) {
    return fail(res, e);
  }
};
