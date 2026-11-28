import { test, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import Stripe from "stripe";
import User from "../models/UserModels.js";
import Food from "../models/foodModels.js";
import Order from "../models/orderModels.js";
import auth, { requireAdmin } from "../middleware/auth.js";
import { registerUser, loginUser } from "../controllers/userControllers.js";
import {
  addToCart,
  removeFromCart,
  getCart,
} from "../controllers/cartControllers.js";
import { listFood } from "../controllers/foodControllers.js";
import {
  placeOrder,
  verifyOrder,
  applyPaidSession,
  stripeWebhook,
  updateStatus,
} from "../controllers/orderControllers.js";
import { items, priceOrder } from "../lib/validation.js";
import { imageExtension } from "../middleware/uploads.js";
import { createApp } from "../app.js";
const owner = "111111111111111111111111",
  foodId = "222222222222222222222222",
  orderId = "333333333333333333333333";
const secret = "synthetic-test-secret-never-use-for-real-accounts";
const response = () => ({
  payload: null,
  statusCode: 200,
  status(n) {
    this.statusCode = n;
    return this;
  },
  json(value) {
    this.payload = value;
    return this;
  },
});
const signed = (id = owner, options = {}) =>
  jwt.sign({ id }, secret, {
    issuer: "food-delivery",
    audience: "food-delivery-client",
    expiresIn: "2h",
    ...options,
  });
const address = Object.fromEntries(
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
  ].map((x) => [x, "demo"]),
);
let env;
beforeEach(() => {
  env = { ...process.env };
  process.env.JWT_SECRET = secret;
  process.env.PAYMENT_MODE = "demo";
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
});
afterEach(() => {
  mock.restoreAll();
  for (const key of [
    "JWT_SECRET",
    "PAYMENT_MODE",
    "STRIPE_SECRET_KEY",
    "STRIPE_WEBHOOK_SECRET",
  ]) {
    if (env[key] === undefined) delete process.env[key];
    else process.env[key] = env[key];
  }
});
test("app imports without database or network startup", () => {
  assert.equal(typeof createApp(), "function");
  assert.equal(User.db.readyState, 0);
});
for (const [name, token] of [
  ["missing", undefined],
  ["invalid", "invalid"],
  ["expired", signed(owner, { expiresIn: -1 })],
])
  test(`${name} token rejects access`, async () => {
    const res = response();
    let called = false;
    await auth({ headers: { token }, body: {} }, res, () => {
      called = true;
    });
    assert.equal(called, false);
    assert.equal(res.statusCode, 401);
  });
test("identity and role are loaded from the database, not caller fields", async () => {
  mock.method(User, "findById", () => ({
    select: async () => ({ _id: owner, role: "customer" }),
  }));
  const req = {
    headers: { authorization: "Bearer " + signed() },
    body: { userId: "attacker", role: "admin" },
  };
  let called = false;
  await auth(req, response(), () => {
    called = true;
  });
  assert.ok(called);
  assert.deepEqual(req.auth, { id: owner, role: "customer" });
  assert.equal(req.body.userId, owner);
});
test("deleted account cannot reuse a valid token", async () => {
  mock.method(User, "findById", () => ({ select: async () => null }));
  const res = response();
  await auth({ headers: { token: signed() } }, res, () => assert.fail());
  assert.equal(res.statusCode, 401);
});
test("customer cannot enter administrator handler", () => {
  const res = response();
  requireAdmin({ auth: { role: "customer" } }, res, () => assert.fail());
  assert.equal(res.statusCode, 403);
});
test("administrator can enter administrator handler", () => {
  let called = false;
  requireAdmin({ auth: { role: "admin" } }, response(), () => {
    called = true;
  });
  assert.ok(called);
});
for (const body of [
  { email: "invalid", password: "longpassword", name: "Demo" },
  { email: "demo@example.test", password: "short", name: "Demo" },
  { email: "demo@example.test", password: {}, name: "Demo" },
])
  test(
    "invalid registration is rejected before database access " +
      JSON.stringify(body),
    async () => {
      const find = mock.method(User, "findOne", () => {
        throw Error("must not query");
      });
      const res = response();
      await registerUser({ body }, res);
      assert.equal(res.statusCode, 400);
      assert.equal(find.mock.callCount(), 0);
    },
  );
test("registration hashes password, ignores requested admin role, and expires JWT", async () => {
  mock.method(User, "findOne", async () => null);
  let saved;
  mock.method(User.prototype, "save", async function () {
    saved = this;
    return this;
  });
  const res = response();
  await registerUser(
    {
      body: {
        name: "Demo",
        email: "DEMO@example.test",
        password: "demopassword",
        role: "admin",
      },
    },
    res,
  );
  assert.equal(res.statusCode, 201);
  assert.equal(saved.role, "customer");
  assert.equal(saved.email, "demo@example.test");
  assert.ok(await bcrypt.compare("demopassword", saved.password));
  const token = jwt.verify(res.payload.token, secret, {
    issuer: "food-delivery",
    audience: "food-delivery-client",
  });
  assert.equal(token.exp - token.iat, 7200);
});
test("login returns one generic invalid-credentials message", async () => {
  mock.method(User, "findOne", async () => null);
  const res = response();
  await loginUser(
    { body: { email: "missing@example.test", password: "demopassword" } },
    res,
  );
  assert.equal(res.statusCode, 401);
  assert.equal(res.payload.message, "Invalid email or password");
});
test("login with a valid password returns the stored role", async () => {
  mock.method(User, "findOne", async () => ({
    _id: owner,
    role: "admin",
    password: await bcrypt.hash("demopassword", 4),
  }));
  const res = response();
  await loginUser(
    { body: { email: "demo@example.test", password: "demopassword" } },
    res,
  );
  assert.equal(res.payload.role, "admin");
});
test("cart rejects path injection before database access", async () => {
  const res = response();
  await addToCart(
    { auth: { id: owner }, body: { itemId: "__proto__.role" } },
    res,
  );
  assert.equal(res.statusCode, 400);
});
test("cart increment is atomic and bounded", async () => {
  mock.method(Food, "exists", async () => true);
  const update = mock.method(User, "findOneAndUpdate", async () => ({
    _id: owner,
  }));
  await addToCart(
    { auth: { id: owner }, body: { itemId: foodId } },
    response(),
  );
  const [filter, change] = update.mock.calls[0].arguments;
  assert.equal(filter._id, owner);
  assert.deepEqual(change, { $inc: { ["cartData." + foodId]: 1 } });
  assert.equal(filter.$or[0]["cartData." + foodId].$lt, 99);
});
test("cart removal only decrements a positive quantity", async () => {
  const update = mock.method(User, "updateOne", async () => ({}));
  await removeFromCart(
    { auth: { id: owner }, body: { itemId: foodId } },
    response(),
  );
  assert.equal(update.mock.calls[0].arguments[0]["cartData." + foodId].$gt, 0);
});
test("cart read uses authenticated account", async () => {
  const read = mock.method(User, "findById", () => ({
    select: async () => ({ cartData: {} }),
  }));
  await getCart({ auth: { id: owner } }, response());
  assert.equal(read.mock.calls[0].arguments[0], owner);
});
for (const quantity of [-1, 0, 1.5, 100])
  test("invalid order quantity " + quantity, () =>
    assert.throws(() => items([{ _id: foodId, quantity }])),
  );
test("duplicate order lines are rejected", () =>
  assert.throws(() =>
    items([
      { _id: foodId, quantity: 1 },
      { _id: foodId, quantity: 1 },
    ]),
  ));
test("server prices ignore client prices, totals, and names", () => {
  const priced = priceOrder(
    items([{ _id: foodId, quantity: 2, price: 0, name: "free" }]),
    [{ _id: foodId, name: "Catalog item", price: 10.25 }],
  );
  assert.equal(priced.amountPaise, 2250);
  assert.equal(priced.items[0].name, "Catalog item");
});
test("removed catalog item blocks checkout", () =>
  assert.throws(() => priceOrder([{ _id: foodId, quantity: 1 }], [])));
test("demo checkout never marks an order paid", async () => {
  mock.method(Food, "find", async () => [
    { _id: foodId, name: "Food", price: 20 },
  ]);
  let saved;
  mock.method(Order.prototype, "save", async function () {
    saved = this;
    return this;
  });
  const res = response();
  await placeOrder(
    {
      auth: { id: owner },
      body: { items: [{ _id: foodId, quantity: 1 }], amount: 0, address },
    },
    res,
  );
  assert.equal(res.statusCode, 201);
  assert.equal(res.payload.demo, true);
  assert.equal(saved.payment, false);
  assert.equal(saved.amountPaise, 2200);
  assert.ok(!res.payload.session_url.includes("success=true"));
});
test("live Stripe credentials cannot activate checkout", async () => {
  process.env.PAYMENT_MODE = "stripe";
  process.env.STRIPE_SECRET_KEY = "sk_live_not_a_real_key";
  mock.method(Food, "find", async () => [
    { _id: foodId, name: "Food", price: 20 },
  ]);
  const res = response();
  await placeOrder(
    {
      auth: { id: owner },
      body: { items: [{ _id: foodId, quantity: 1 }], address },
    },
    res,
  );
  assert.equal(res.statusCode, 503);
});
test("browser success=true cannot change payment state", async () => {
  mock.method(Order, "findOne", async () => ({
    payment: false,
    paymentStatus: "pending",
    paymentMode: "stripe",
  }));
  const update = mock.method(Order, "updateOne", async () => {
    throw Error("must not update");
  });
  const res = response();
  await verifyOrder(
    { auth: { id: owner }, body: { orderId, success: "true" } },
    res,
  );
  assert.equal(res.payload.payment, false);
  assert.equal(update.mock.callCount(), 0);
});
test("verification cannot read another account order", async () => {
  const read = mock.method(Order, "findOne", async () => null);
  const res = response();
  await verifyOrder({ auth: { id: owner }, body: { orderId } }, res);
  assert.equal(read.mock.calls[0].arguments[0].userId, owner);
  assert.equal(res.statusCode, 404);
});
test("paid webhook requires paid INR currency", async () => {
  await assert.rejects(() =>
    applyPaidSession({ payment_status: "unpaid", currency: "inr" }),
  );
  await assert.rejects(() =>
    applyPaidSession({ payment_status: "paid", currency: "usd" }),
  );
});
test("paid webhook matches provider session, order, and amount atomically", async () => {
  const update = mock.method(Order, "updateOne", async () => ({
    matchedCount: 1,
  }));
  await applyPaidSession({
    payment_status: "paid",
    currency: "inr",
    metadata: { orderId },
    id: "cs_test_demo",
    amount_total: 2200,
  });
  const [filter, change] = update.mock.calls[0].arguments;
  assert.deepEqual(filter, {
    _id: orderId,
    paymentMode: "stripe",
    checkoutSessionId: "cs_test_demo",
    amountPaise: 2200,
    payment: false,
  });
  assert.equal(change.$set.payment, true);
});
test("duplicate paid webhook is idempotent", async () => {
  mock.method(Order, "updateOne", async () => ({ matchedCount: 0 }));
  mock.method(Order, "findOne", async () => ({ payment: true }));
  await applyPaidSession({
    payment_status: "paid",
    currency: "inr",
    metadata: { orderId },
    id: "cs_test_demo",
    amount_total: 2200,
  });
});
test("wrong payment amount is rejected", async () => {
  mock.method(Order, "updateOne", async () => ({ matchedCount: 0 }));
  mock.method(Order, "findOne", async () => null);
  await assert.rejects(() =>
    applyPaidSession({
      payment_status: "paid",
      currency: "inr",
      metadata: { orderId },
      id: "cs_test_demo",
      amount_total: 1,
    }),
  );
});
test("webhook verifies real Stripe-library signatures on original bytes", async () => {
  process.env.STRIPE_SECRET_KEY = "sk_test_synthetic";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_synthetic";
  const body = Buffer.from(
    JSON.stringify({
      id: "evt_test",
      type: "unhandled.event",
      data: { object: {} },
    }),
  );
  const signature = Stripe.webhooks.generateTestHeaderString({
    payload: body.toString(),
    secret: process.env.STRIPE_WEBHOOK_SECRET,
  });
  const res = response();
  await stripeWebhook(
    { body, headers: { "stripe-signature": signature } },
    res,
  );
  assert.deepEqual(res.payload, { received: true });
  const bad = response();
  await stripeWebhook(
    { body: Buffer.from("{}"), headers: { "stripe-signature": signature } },
    bad,
  );
  assert.equal(bad.statusCode, 400);
});
test("invalid status cannot reach order persistence", async () => {
  const res = response();
  await updateStatus({ body: { orderId, status: "Paid" } }, res);
  assert.equal(res.statusCode, 400);
});
test("upload validation examines bytes, not filename or claimed MIME", () => {
  assert.equal(
    imageExtension({
      buffer: Buffer.from("<script>bad</script>"),
      mimetype: "image/png",
    }),
    null,
  );
  assert.equal(
    imageExtension({ buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) }),
    "png",
  );
});
test("catalog failures produce a controlled server error", async () => {
  mock.method(Food, "find", () => ({
    limit: async () => {
      throw Error("database secret");
    },
  }));
  const res = response();
  await listFood({}, res);
  assert.equal(res.statusCode, 500);
  assert.equal(res.payload.message, "Request failed");
});
