import mongoose from "mongoose";
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function text(value, name, max = 200) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw new HttpError(400, `Invalid ${name}`);
  return value.trim();
}
export function objectId(value) {
  if (typeof value !== "string" || !mongoose.isObjectIdOrHexString(value))
    throw new HttpError(400, "Invalid item or order ID");
  return value;
}
export function fail(res, error) {
  return res.status(error.status || 500).json({
    success: false,
    message: error.status ? error.message : "Request failed",
  });
}
export function address(value) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new HttpError(400, "Delivery address required");
  return Object.fromEntries(
    [
      "firstName",
      "lastName",
      "email",
      "street",
      "city",
      "state",
      "zipcode",
      "country",
      "phone",
    ].map((k) => [k, text(value[k], k, k === "street" ? 300 : 100)]),
  );
}
export function items(value) {
  if (!Array.isArray(value) || !value.length || value.length > 50)
    throw new HttpError(400, "Cart must contain 1–50 items");
  const seen = new Set();
  return value.map((item) => {
    const id = objectId(item?._id || item?.itemId);
    if (seen.has(id)) throw new HttpError(400, "Duplicate cart item");
    seen.add(id);
    if (
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 99
    )
      throw new HttpError(400, "Quantity must be 1–99");
    return { _id: id, quantity: item.quantity };
  });
}
export function priceOrder(requested, catalog) {
  const byId = new Map(catalog.map((x) => [String(x._id), x]));
  const rows = requested.map((item) => {
    const food = byId.get(item._id);
    if (!food) throw new HttpError(400, "Item no longer available");
    const paise = Math.round(Number(food.price) * 100);
    if (!Number.isSafeInteger(paise) || paise <= 0)
      throw new HttpError(400, "Invalid catalog price");
    return {
      _id: item._id,
      name: food.name,
      quantity: item.quantity,
      price: paise / 100,
    };
  });
  const amountPaise = rows.reduce(
    (n, x) => n + Math.round(x.price * 100) * x.quantity,
    200,
  );
  if (!Number.isSafeInteger(amountPaise) || amountPaise > 10000000)
    throw new HttpError(400, "Order total out of range");
  return { items: rows, amountPaise, amount: amountPaise / 100 };
}
