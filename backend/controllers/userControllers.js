import User from "../models/UserModels.js";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import validator from "validator";
import { text, fail, HttpError } from "../lib/validation.js";
const tokenFor = (user) =>
  jwt.sign({ id: String(user._id) }, process.env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "2h",
    issuer: "food-delivery",
    audience: "food-delivery-client",
  });
const credentials = (body) => {
  const email = text(body?.email, "email", 254).toLowerCase();
  const password = body?.password;
  if (
    !validator.isEmail(email) ||
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password) > 72
  )
    throw new HttpError(400, "Valid email and password of 8–72 bytes required");
  return { email, password };
};
export const registerUser = async (req, res) => {
  try {
    const { email, password } = credentials(req.body);
    const name = text(req.body.name, "name", 100);
    if (await User.findOne({ email }))
      throw new HttpError(409, "Account already exists");
    const user = await new User({
      name,
      email,
      password: await bcrypt.hash(password, 12),
      role: "customer",
    }).save();
    return res
      .status(201)
      .json({ success: true, token: tokenFor(user), role: user.role });
  } catch (error) {
    if (error.code === 11000)
      error = new HttpError(409, "Account already exists");
    return fail(res, error);
  }
};
export const loginUser = async (req, res) => {
  try {
    const { email, password } = credentials(req.body);
    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.password)))
      throw new HttpError(401, "Invalid email or password");
    return res.json({
      success: true,
      token: tokenFor(user),
      role: user.role || "customer",
    });
  } catch (error) {
    return fail(res, error);
  }
};
