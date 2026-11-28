# Architecture

```mermaid
flowchart LR
    C[Customer React app :5173] --> API[Express API :4000]
    A[Admin React app :5174] -->|Bearer JWT| API
    API --> AUTH[JWT verification and current database role]
    AUTH --> CTRL[Validated controllers]
    CTRL --> DB[(MongoDB / Mongoose)]
    CTRL --> IMG[Validated images on local disk]
    CTRL --> STRIPE[Optional Stripe test checkout]
    STRIPE -->|Signed raw webhook| API
```

`app.js` constructs the application; `server.js` validates configuration,
connects to MongoDB, and binds a loopback listener. The raw webhook route precedes
the JSON parser, preserving signature verification bytes.

JWTs expire after two hours and have fixed issuer, audience, and HS256 algorithm.
Middleware loads the current user and role, rejects deleted accounts, and ignores
client-supplied identity. Public registration always assigns the customer role.
Administrative role promotion is a local command, not a public API.

Cart additions use atomic conditional increments, with quantities bounded to
1–99. Checkout accepts IDs and quantities, looks up catalog records, and computes
integer paise totals including delivery; client prices are ignored. Orders store
that price snapshot and the matching payment session. Payment completion uses a
conditional database update, so repeated valid events do not repeat settlement.
The browser verification endpoint is read-only and owner-scoped.

Models: User (identity, hash, role, cart), Food (catalog data, price, image), Order
(owner, item snapshot, amountPaise, address, fulfillment/payment state, unique
partial checkoutSessionId index). There is no stock reservation or distributed
transaction across cart, order, and payment provider. Test-mode payment success
is handled, but a production service would need cancellation, refund, reconciliation,
observability, and recovery workflows before accepting real payments.
