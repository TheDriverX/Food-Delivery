import User from "../models/UserModels.js";
import Food from "../models/foodModels.js";
import { objectId, fail, HttpError } from "../lib/validation.js";
export const addToCart = async (req, res) => {
  try {
    const id = objectId(req.body.itemId);
    if (!(await Food.exists({ _id: id })))
      throw new HttpError(404, "Item not found");
    const user = await User.findOneAndUpdate(
      {
        _id: req.auth.id,
        $or: [
          { [`cartData.${id}`]: { $lt: 99 } },
          { [`cartData.${id}`]: { $exists: false } },
        ],
      },
      { $inc: { [`cartData.${id}`]: 1 } },
      { new: true },
    );
    if (!user) throw new HttpError(409, "Cart quantity limit reached");
    return res.json({ success: true, message: "Added to cart" });
  } catch (e) {
    return fail(res, e);
  }
};
export const removeFromCart = async (req, res) => {
  try {
    const id = objectId(req.body.itemId);
    await User.updateOne(
      { _id: req.auth.id, [`cartData.${id}`]: { $gt: 0 } },
      { $inc: { [`cartData.${id}`]: -1 } },
    );
    return res.json({ success: true, message: "Removed from cart" });
  } catch (e) {
    return fail(res, e);
  }
};
export const getCart = async (req, res) => {
  try {
    const user = await User.findById(req.auth.id).select("cartData");
    if (!user) throw new HttpError(404, "Account not found");
    return res.json({ success: true, cartData: user.cartData });
  } catch (e) {
    return fail(res, e);
  }
};
