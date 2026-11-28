import Order from "../models/orderModels.js";
import Food from "../models/foodModels.js";
import Stripe from "stripe";
import {
  items,
  address,
  priceOrder,
  objectId,
  fail,
  HttpError,
} from "../lib/validation.js";
export const paymentClient = () => {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key?.startsWith("sk_test_"))
    throw new HttpError(503, "Stripe test-mode checkout is not configured");
  return new Stripe(key);
};
export const placeOrder = async (req, res) => {
  try {
    const requested = items(req.body.items);
    const delivery = address(req.body.address);
    const priced = priceOrder(
      requested,
      await Food.find({ _id: { $in: requested.map((x) => x._id) } }),
    );
    const demo = process.env.PAYMENT_MODE === "demo";
    if (!demo) paymentClient();
    const order = await new Order({
      userId: req.auth.id,
      ...priced,
      address: delivery,
      paymentMode: demo ? "demo" : "stripe",
      paymentStatus: demo ? "demo" : "pending",
    }).save();
    const origin = process.env.FRONTEND_URL || "http://localhost:5173";
    if (demo)
      return res.status(201).json({
        success: true,
        demo: true,
        session_url: `${origin}/verify?orderId=${order._id}`,
      });
    const stripe = paymentClient();
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        client_reference_id: String(order._id),
        metadata: { orderId: String(order._id) },
        line_items: [
          ...priced.items.map((x) => ({
            price_data: {
              currency: "inr",
              product_data: { name: x.name },
              unit_amount: Math.round(x.price * 100),
            },
            quantity: x.quantity,
          })),
          {
            price_data: {
              currency: "inr",
              product_data: { name: "Delivery" },
              unit_amount: 200,
            },
            quantity: 1,
          },
        ],
        success_url: `${origin}/verify?orderId=${order._id}`,
        cancel_url: `${origin}/verify?orderId=${order._id}`,
      },
      { idempotencyKey: `checkout-${order._id}` },
    );
    await Order.updateOne(
      { _id: order._id },
      { $set: { checkoutSessionId: session.id } },
    );
    return res.status(201).json({ success: true, session_url: session.url });
  } catch (e) {
    return fail(res, e);
  }
};
export const verifyOrder = async (req, res) => {
  try {
    const id = objectId(req.body.orderId);
    const order = await Order.findOne({ _id: id, userId: req.auth.id });
    if (!order) throw new HttpError(404, "Order not found");
    return res.json({
      success: true,
      payment: order.payment,
      paymentStatus: order.paymentStatus,
      demo: order.paymentMode === "demo",
    });
  } catch (e) {
    return fail(res, e);
  }
};
export async function applyPaidSession(session) {
  if (session.payment_status !== "paid" || session.currency !== "inr")
    throw new HttpError(400, "Payment is not a paid INR transaction");
  const id = objectId(session.metadata?.orderId);
  const result = await Order.updateOne(
    {
      _id: id,
      paymentMode: "stripe",
      checkoutSessionId: session.id,
      amountPaise: session.amount_total,
      payment: false,
    },
    { $set: { payment: true, paymentStatus: "paid" } },
  );
  if (result.matchedCount === 0) {
    const existing = await Order.findOne({
      _id: id,
      paymentMode: "stripe",
      checkoutSessionId: session.id,
      amountPaise: session.amount_total,
      payment: true,
    });
    if (!existing) throw new HttpError(400, "Payment does not match order");
  }
}
export const stripeWebhook = async (req, res) => {
  try {
    if (!process.env.STRIPE_WEBHOOK_SECRET)
      throw new HttpError(503, "Webhook is not configured");
    let event;
    try {
      event = paymentClient().webhooks.constructEvent(
        req.body,
        req.headers["stripe-signature"],
        process.env.STRIPE_WEBHOOK_SECRET,
      );
    } catch {
      throw new HttpError(400, "Invalid webhook signature");
    }
    if (
      [
        "checkout.session.completed",
        "checkout.session.async_payment_succeeded",
      ].includes(event.type)
    ) {
      if (event.data.object.payment_status === "paid")
        await applyPaidSession(event.data.object);
    }
    return res.json({ received: true });
  } catch (e) {
    return fail(res, e);
  }
};
export const userOrders = async (req, res) => {
  try {
    return res.json({
      success: true,
      data: await Order.find({ userId: req.auth.id })
        .sort({ date: -1 })
        .limit(100),
    });
  } catch (e) {
    return fail(res, e);
  }
};
export const listOrders = async (_req, res) => {
  try {
    return res.json({
      success: true,
      data: await Order.find({}).sort({ date: -1 }).limit(100),
    });
  } catch (e) {
    return fail(res, e);
  }
};
export const updateStatus = async (req, res) => {
  try {
    const id = objectId(req.body.orderId);
    if (
      !["Food Processing", "Out for delivery", "Delivered"].includes(
        req.body.status,
      )
    )
      throw new HttpError(400, "Invalid order status");
    const result = await Order.updateOne(
      { _id: id, $or: [{ payment: true }, { paymentMode: "demo" }] },
      { $set: { status: req.body.status } },
    );
    if (!result.matchedCount)
      throw new HttpError(409, "Order unavailable or payment pending");
    return res.json({ success: true, message: "Status updated" });
  } catch (e) {
    return fail(res, e);
  }
};
