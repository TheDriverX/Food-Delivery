import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import net from "node:net";
import { spawn } from "node:child_process";
import mongoose from "mongoose";
import Stripe from "stripe";
import { createApp } from "../app.js";
import User from "../models/UserModels.js";
import Food from "../models/foodModels.js";
import Order from "../models/orderModels.js";
const mongod = process.env.MONGOD_PATH;
async function freePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => {
    socket.once("error", reject);
    socket.listen(0, "127.0.0.1", resolve);
  });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}
test(
  "isolated MongoDB and HTTP integration",
  { skip: !mongod, timeout: 45000 },
  async (t) => {
    const directory = await mkdtemp(path.join(tmpdir(), "food-integration-"));
    const port = await freePort();
    const child = spawn(
      mongod,
      [
        "--dbpath",
        directory,
        "--bind_ip",
        "127.0.0.1",
        "--port",
        String(port),
        "--quiet",
      ],
      { stdio: "ignore" },
    );
    let childError;
    child.on("error", (e) => {
      childError = e;
    });
    let server;
    const previous = { ...process.env };
    process.env.JWT_SECRET =
      "synthetic-integration-key-never-used-outside-tests";
    process.env.PAYMENT_MODE = "demo";
    process.env.UPLOAD_DIR = path.join(directory, "uploads");
    process.env.STRIPE_SECRET_KEY = "sk_test_synthetic";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_synthetic";
    try {
      for (let attempt = 0; attempt < 30; attempt++) {
        if (childError) throw childError;
        try {
          await mongoose.connect(
            `mongodb://127.0.0.1:${port}/isolated_portfolio_test`,
            { serverSelectionTimeoutMS: 400 },
          );
          break;
        } catch (e) {
          if (attempt === 29) throw e;
          await new Promise((r) => setTimeout(r, 100));
        }
      }
      await Promise.all([User.init(), Food.init(), Order.init()]);
      server = createApp().listen(0, "127.0.0.1");
      await new Promise((resolve, reject) => {
        server.once("listening", resolve);
        server.once("error", reject);
      });
      const base = `http://127.0.0.1:${server.address().port}`;
      async function call(route, body, token) {
        const res = await fetch(base + route, {
          method: body === undefined ? "GET" : "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { token } : {}),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        return { status: res.status, data: await res.json() };
      }
      const registration = await call("/api/user/register", {
        name: "Synthetic Customer",
        email: "customer@example.test",
        password: "synthetic-password",
        role: "admin",
      });
      assert.equal(registration.status, 201);
      const customer = registration.data.token;
      const second = await call("/api/user/register", {
        name: "Other",
        email: "other@example.test",
        password: "synthetic-password",
      });
      const other = second.data.token;
      const adminRegistration = await call("/api/user/register", {
        name: "Admin",
        email: "admin@example.test",
        password: "synthetic-password",
      });
      await User.updateOne(
        { email: "admin@example.test" },
        { $set: { role: "admin" } },
      );
      const admin = adminRegistration.data.token;
      let food, order;
      await t.test("self-registration cannot grant admin access", async () => {
        assert.equal(
          (await call("/api/order/list", undefined, customer)).status,
          403,
        );
        assert.equal((await call("/api/order/list")).status, 401);
        assert.equal(
          (await call("/api/order/list", undefined, admin)).status,
          200,
        );
      });
      await t.test(
        "administrator creates a catalog item through multipart HTTP upload",
        async () => {
          const form = new FormData();
          for (const [k, v] of Object.entries({
            name: "Synthetic meal",
            description: "Test only",
            price: "12.50",
            category: "Demo",
          }))
            form.set(k, v);
          form.set(
            "image",
            new Blob(
              [
                Buffer.from(
                  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQAAAABJRU5ErkJggg==",
                  "base64",
                ),
              ],
              { type: "image/png" },
            ),
            "demo.png",
          );
          const res = await fetch(base + "/api/food/add", {
            method: "POST",
            headers: { token: admin },
            body: form,
          });
          assert.equal(res.status, 201);
          food = await Food.findOne({ name: "Synthetic meal" });
          assert.ok(food);
        },
      );
      await t.test(
        "concurrent cart increments do not lose updates",
        async () => {
          const results = await Promise.all(
            Array.from({ length: 10 }, () =>
              call("/api/cart/add", { itemId: String(food._id) }, customer),
            ),
          );
          assert.ok(results.every((r) => r.status === 200));
          const result = await call("/api/cart/get", {}, customer);
          assert.equal(result.data.cartData[String(food._id)], 10);
        },
      );
      await t.test(
        "checkout stores server-priced totals and an unpaid demo state",
        async () => {
          const result = await call(
            "/api/order/place",
            {
              items: [{ _id: String(food._id), quantity: 2, price: 0 }],
              amount: 0,
              address: Object.fromEntries(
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
                ].map((x) => [x, "synthetic"]),
              ),
            },
            customer,
          );
          assert.equal(result.status, 201);
          order = await Order.findOne({ paymentMode: "demo" });
          assert.equal(order.amountPaise, 2700);
          assert.equal(order.payment, false);
          assert.equal(result.data.demo, true);
        },
      );
      await t.test("browser flags cannot mark demo orders paid", async () => {
        const result = await call(
          "/api/order/verify",
          { orderId: String(order._id), success: "true" },
          customer,
        );
        assert.equal(result.data.payment, false);
        assert.equal((await Order.findById(order._id)).payment, false);
      });
      await t.test("another user cannot inspect the order", async () => {
        assert.equal(
          (
            await call(
              "/api/order/verify",
              { orderId: String(order._id) },
              other,
            )
          ).status,
          404,
        );
        assert.deepEqual(
          (await call("/api/order/userorders", {}, other)).data.data,
          [],
        );
      });
      await t.test(
        "admin-only status changes are enforced through actual routes",
        async () => {
          assert.equal(
            (
              await call(
                "/api/order/status",
                { orderId: String(order._id), status: "Delivered" },
                customer,
              )
            ).status,
            403,
          );
          assert.equal(
            (
              await call(
                "/api/order/status",
                { orderId: String(order._id), status: "Delivered" },
                admin,
              )
            ).status,
            200,
          );
        },
      );
      await t.test(
        "signed Stripe webhook persists payment once, including replay",
        async () => {
          const target = await Order.create({
            userId: String(order.userId),
            items: [],
            amount: 27,
            amountPaise: 2700,
            address: { test: true },
            paymentMode: "stripe",
            paymentStatus: "pending",
            checkoutSessionId: "cs_test_integration",
          });
          const body = JSON.stringify({
            id: "evt_synthetic",
            type: "checkout.session.completed",
            data: {
              object: {
                id: "cs_test_integration",
                metadata: { orderId: String(target._id) },
                amount_total: 2700,
                currency: "inr",
                payment_status: "paid",
              },
            },
          });
          const signature = Stripe.webhooks.generateTestHeaderString({
            payload: body,
            secret: process.env.STRIPE_WEBHOOK_SECRET,
          });
          for (let n = 0; n < 2; n++) {
            const res = await fetch(base + "/api/payments/stripe/webhook", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "stripe-signature": signature,
              },
              body,
            });
            assert.equal(res.status, 200);
          }
          assert.equal(
            (await Order.findById(target._id)).paymentStatus,
            "paid",
          );
        },
      );
    } finally {
      if (server) {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
      }
      await mongoose.disconnect();
      if (child.exitCode === null) {
        const exited = new Promise((resolve) => child.once("exit", resolve));
        child.kill("SIGTERM");
        await exited;
      }
      await rm(directory, { recursive: true, force: true });
      for (const key of [
        "JWT_SECRET",
        "PAYMENT_MODE",
        "STRIPE_SECRET_KEY",
        "STRIPE_WEBHOOK_SECRET",
        "UPLOAD_DIR",
      ]) {
        if (previous[key] === undefined) delete process.env[key];
        else process.env[key] = previous[key];
      }
    }
  },
);
