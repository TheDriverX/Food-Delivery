# Verification

`cd backend && npm test` runs controller, middleware, and validation tests with
stubbed Mongoose operations. Checks cover JWT validation/expiry, database role
checks, password hashing, registration roles, bounded atomic carts, input/image
validation, server-side pricing, order ownership, and payment state transitions.
Stripe webhook tests use the actual SDK's signature generation and verification
against synthetic events. No payment-provider request is made.

`MONGOD_PATH=/path/to/mongod npm run test:integration` additionally starts an
isolated temporary MongoDB and real HTTP listener. It checks registration/login,
admin permissions, multipart uploads, concurrent cart increments, database-priced
demo orders, spoofed payment success, owner isolation, admin status updates, and
signed webhook persistence/replay. It uses a separate port/database directory,
not your configured development database. Without MONGOD_PATH it explicitly skips.

`npm run lint -- --max-warnings 0` and `npm run build` in frontend/ and admin/
verify code conventions, hook dependencies, and Vite production bundles.
The prepared GitHub Actions workflow runs unit tests and both builds; the optional
MongoDB integration suite is documented separately and has not run in GitHub.

Remaining validation: browser interaction/accessibility tests and a Stripe test
account checkout. No live transactions or production load claims are established.
The service still needs inventory reservation, authentication abuse controls,
operational monitoring, and payment recovery before a production rollout.

## Latest local results

37 unit/regression checks and 9 real MongoDB/HTTP integration checks passed
(46 total including the integration parent). Both interface builds and lint
with zero warnings passed. Dependency audits reported zero known vulnerabilities
for backend, storefront, and admin lockfiles.
