# API reference

Base URL: `http://localhost:4000`. JSON requests use `Content-Type: application/json`.
Protected routes accept `Authorization: Bearer <token>`; the legacy `token` header
is supported for the existing storefront. Failures use appropriate HTTP status
codes and `{ "success": false, "message": "..." }` responses.

| Method | Path                    | Access           | Purpose                                           |
| ------ | ----------------------- | ---------------- | ------------------------------------------------- |
| GET    | `/`                     | Public           | Availability                                      |
| POST   | `/api/user/register`    | Public           | `name`, `email`, `password`; customer JWT         |
| POST   | `/api/user/login`       | Public           | `email`, `password`; JWT and role                 |
| GET    | `/api/food/list`        | Public           | Catalog, at most 500 items                        |
| POST   | `/api/food/add`         | Admin            | Multipart image/name/description/price/category   |
| POST   | `/api/food/remove`      | Admin            | `id`                                              |
| POST   | `/api/cart/add`         | Customer         | `itemId`; atomic increment, maximum 99            |
| POST   | `/api/cart/remove`      | Customer         | `itemId`; decrement above zero                    |
| POST   | `/api/cart/get`         | Customer         | `{}`; own cart                                    |
| POST   | `/api/order/place`      | Customer         | `items:[{_id,quantity}]`, `address`; checkout URL |
| POST   | `/api/order/userorders` | Customer         | `{}`; latest 100 own orders                       |
| POST   | `/api/order/verify`     | Owner            | `orderId`; reads payment state only               |
| GET    | `/api/order/list`       | Admin            | Latest 100 orders                                 |
| POST   | `/api/order/status`     | Admin            | `orderId`, `status`                               |
| POST   | `/api/order/webhook`    | Stripe signature | Raw body; signed completion events                |
| GET    | `/images/<filename>`    | Public           | Catalog image                                     |

Address fields: firstName, lastName, email, street, city, state, zipcode, country,
phone. Items must have unique valid MongoDB IDs and integer quantities 1–99.
Names and prices supplied by clients are never trusted for checkout totals.
Uploads accept PNG/JPEG/WebP with matching file signatures, at most 2 MB.
Passwords are 8–72 UTF-8 bytes. Statuses: Food Processing, Out for delivery,
Delivered. Unpaid Stripe orders cannot move into fulfillment.

```sh
curl -X POST http://localhost:4000/api/user/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Demo User","email":"demo@example.test","password":"local-demo-password"}'
curl -X POST http://localhost:4000/api/cart/get \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer REPLACE_WITH_LOCAL_DEMO_TOKEN' -d '{}'
```

`PAYMENT_MODE=demo` returns a local verification URL and an explicit demo flag;
orders remain unpaid. `PAYMENT_MODE=stripe` requires test credentials. Neither
`success=true` nor an order ID alone constitutes payment proof.
