# Food Delivery Platform

A MERN portfolio application with a React customer storefront, a role-protected
admin interface, and Express APIs for catalog, accounts, carts, and orders.

## Backend features

- Expiring JWT authentication with bcrypt password hashing; current database
  roles control administrative actions. Clients cannot register as administrators.
- Validated catalog uploads with a 2 MB limit, image signature checks, and random
  filenames; admin-only catalog and order-management endpoints.
- Atomic, bounded cart updates; checkout prices come from the database catalog.
- Explicit no-charge demo orders, or optional Stripe **test-mode** checkout with
  signed, amount/currency/session-matched, replay-safe payment verification.
- Restricted CORS, controlled JSON errors, input validation, and environment
  configuration. Stripe live credentials are rejected.

## Run locally

Use **Node.js 24** and a local development MongoDB. No payment account is needed
for demo mode. In separate terminals, from the repository root:

```sh
# API
cd backend
npm ci
cp .env.example .env
# Set a random JWT_SECRET (at least 32 characters), and your local DB_CONNECT.
npm start

# Customer storefront
cd frontend
npm ci
npm run dev -- --port 5173 --strictPort

# Admin interface
cd admin
npm ci
npm run dev -- --port 5174 --strictPort
```

Open http://localhost:5173 and register a synthetic account. To make that account
an admin in your **local development database**, run from `backend/`:

```sh
npm run create-admin -- demo@example.test
```

Sign in at http://localhost:5174 and add catalog items. The API listens on
127.0.0.1:4000. Both interfaces accept `VITE_API_URL`; defaults work with these
ports. Use a synthetic address when placing a demo order. Demo orders remain
explicitly unpaid and never contact a payment provider.

## Optional Stripe test mode

Set `PAYMENT_MODE=stripe`, a `sk_test_` key in `STRIPE_SECRET_KEY`, and a test
webhook signing secret in `STRIPE_WEBHOOK_SECRET`. Forward test checkout events
to `/api/order/webhook`. Only signed checkout completion/success events with a
matching stored session, amount, currency, and order metadata can mark an order
paid. Browser return parameters cannot change payment status. Local tests sign
synthetic events using the Stripe SDK; an external checkout has not been tested.

## Verification and design

```sh
cd backend
npm test
# Optional real-database checks; point to your own installed mongod executable:
MONGOD_PATH=/path/to/mongod npm run test:integration
# Run separately in frontend/ and admin/:
npm run build
```

Integration tests start a separate temporary MongoDB instance and HTTP server,
use synthetic data, and clean up afterward. They do not connect to your `.env`
database. GitHub Actions runs backend unit checks and both interface builds.

- [Architecture](docs/ARCHITECTURE.md)
- [API reference](docs/API.md)
- [Tests and limitations](docs/TESTING.md)

This is a local portfolio demo. Inventory reservation, refunds, payment failure
recovery/reconciliation, distributed rate limiting, and production operations
are future work. Images use local disk; no S3 integration is claimed here.
