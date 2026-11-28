import jwt from "jsonwebtoken";
import User from "../models/UserModels.js";
const authMiddleWare = async (req, res, next) => {
  const bearer = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
  const token = bearer || req.headers.token;
  if (!token)
    return res
      .status(401)
      .json({ success: false, message: "Sign in required" });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: "food-delivery",
      audience: "food-delivery-client",
    });
    const user = await User.findById(decoded.id).select("_id role");
    if (!user)
      return res
        .status(401)
        .json({ success: false, message: "Invalid session" });
    req.auth = { id: String(user._id), role: user.role || "customer" };
    req.body ??= {};
    req.body.userId = req.auth.id;
    next();
  } catch {
    return res
      .status(401)
      .json({ success: false, message: "Invalid or expired session" });
  }
};
export const requireAdmin = (req, res, next) =>
  req.auth?.role === "admin"
    ? next()
    : res
        .status(403)
        .json({ success: false, message: "Administrator access required" });
export default authMiddleWare;
