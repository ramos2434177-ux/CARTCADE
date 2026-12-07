# Cartcade Database Readiness Audit

**Historical snapshot:** This audit describes the pre-Supabase integration state. See `SUPABASE_FINAL_INTEGRATION.md` for the features integrated afterward.

**Audit date:** 7 December 2026  
**Scope:** Latest Cartcade project archive, including the 17 root-level pages, shared JavaScript data helpers, product catalog, checkout and order flow, rewards, account pages, games, and admin dashboard.

## Overall result

**Cartcade is ready for database design and integration planning, but it is not ready to connect directly to a real database or be treated as a secure multi-user application.** The current application is a browser-only prototype. The centralized `CartCade` helper in `js/storage.js` is a useful transition point, but it reads and writes browser `localStorage` rather than a server API.

## What is already a good starting point

- `js/storage.js` centralizes many data operations behind `CartCade` methods. This gives the project a practical place to introduce API calls later.
- The product catalog has 24 products with stable, unique integer IDs in the seed data. Products have names, categories, prices, optional sale prices, stock, image URLs, descriptions, and features.
- Orders already contain an order number, customer snapshot, user ID when the customer is signed in, item snapshots, quantities, price totals, payment fields, delivery status, and status history.
- Reward history records include game/activity, coin amount, score, date, and an associated user ID for signed-in users.
- Wishlist, recently viewed products, vouchers, progress, and product reviews already have identifiable data concepts.
- The admin dashboard already has product and order management screens. Those screens can later become consumers of authenticated admin API endpoints.

## Blockers before using a real database

| Area | Current implementation | Required before database integration |
|---|---|---|
| Accounts | `cartcade_users` stores account records in localStorage. Passwords are stored as plain text. | Store password hashes on the server, validate credentials server-side, and issue secure server-managed sessions. Existing plain-text passwords must not be copied into production as-is. |
| Admin access | `admin.js` contains the demo username and password in client-side JavaScript. The same demo password is displayed in `admin.html`. | Remove hard-coded credentials. Add a server-verified admin role and protect every admin API route on the server. |
| Session | `cartcade_session` stores a user ID in localStorage. | Use a secure server session or a properly implemented authentication token. Never trust a user ID supplied by the browser as proof of identity. |
| Shopping cart | `cartcade_cart` is one shared browser key, not a cart per account. | Store carts by user ID (and optionally a guest session ID) so switching accounts cannot expose or replace another user's cart. |
| Products and stock | `cartcade_products` holds the editable catalog and stock in one browser. | Store product records centrally. Validate prices and stock on the server and deduct stock in a database transaction during checkout. |
| Orders | `cartcade_orders` is stored in localStorage. Checkout builds and saves the order in the browser. | Create orders through the server. Recalculate totals, validate vouchers, reserve/deduct stock, and write the order and order items atomically. |
| Order privacy | The confirmation page can load an order by its number from browser storage; the number in the URL is not an authorization check. | Verify ownership or a secure guest-order access token on the server before returning order details. |
| Vouchers and rewards | Voucher balances, Shop Coins, and reward history are editable in browser storage. | Make the database the source of truth. Record coin changes in a transaction ledger and prevent duplicate game rewards with server-validated idempotency keys. |
| Reviews | Reviews are kept in a browser-wide product review object. Purchase checks happen in client code. | Enforce one review per eligible customer/product with server-side purchase verification and database constraints. |
| Concurrency | Stock changes and checkout rollback happen with sequential localStorage writes. | Use database transactions and constraints to prevent overselling, duplicate voucher redemption, or inconsistent orders when two users act at once. |
| API layer | The site has no backend API or database connection. | Add server endpoints and change the `CartCade` data methods to call them. Keep connection credentials on the server, never in browser JavaScript. |

## Current browser storage map

The following existing keys should be treated as migration sources, not as a permanent multi-user database:

- `cartcade_users`, `cartcade_session`, and `cartcade_remember_email`
- `cartcade_products` and `cartcade_catalog_expansion_v1`
- `cartcade_cart` and `cartcade_orders`
- `shoprpgCoins` and `shoprpgRewardHistory` (legacy names retained for compatibility)
- `totalShopCoins` (legacy Flash Sale balance, imported by the shared helper when present)
- Per-user voucher keys: `cartcade_vouchers_user_<id>` and `cartcade_applied_voucher_user_<id>`; guest equivalents are also used.
- Per-user wishlist, recently viewed, and progression keys beginning with `cartcade_wishlist_`, `cartcade_recently_viewed_`, and `cartcade_progress_`
- `cartcade_product_reviews`, `cartcade_flash_sale_ends`, and game/audio preference or best-score keys

**Important:** The cart and product-review stores are not currently isolated by account. Reward history and coins have user-aware behavior in the shared helper, but other game-specific best-score keys may remain browser-wide.

## Suggested relational database structure

A straightforward SQL structure for the current feature set would be:

1. `users` — ID, username, normalized email, password hash, role, created/updated timestamps.
2. `products` — ID, name, category ID, description, price, sale price, stock, image URL, badge, active flag, timestamps.
3. `categories` — ID and unique category name.
4. `carts` and `cart_items` — one cart per signed-in user or guest session; item rows reference products and quantities.
5. `orders` and `order_items` — order owner/guest reference, unique order number, customer and address snapshots, totals, payment/delivery states, timestamps; item rows keep product name and unit-price snapshots.
6. `vouchers` and `user_vouchers` (or `voucher_redemptions`) — voucher definitions, assigned customer, expiry, redemption status, and the order that used it.
7. `coin_transactions` — user, source game/action, earned or spent type, amount, score, timestamp, and a unique idempotency key.
8. `wishlists` and `recently_viewed` — user/product relationships with timestamps.
9. `product_reviews` — product, user, rating, comment, created/updated timestamps, with a unique `(product_id, user_id)` constraint if one review per customer is intended.
10. `user_progress`, `user_achievements`, and `daily_mission_progress` — XP, unlocked achievements, and daily mission state.
11. `order_status_history` and `payment_status_history` — auditable changes rather than overwriting only the current status.

Use database-generated primary keys (or UUIDs) and unique constraints for emails, order numbers, voucher codes, and idempotency keys. Keep the current product IDs where practical during the first migration so existing cart/order item references can be mapped.

## Recommended integration sequence

1. Choose the backend and database required by the class. For a conventional relational database project using the existing plain JavaScript front end, a small PHP API with MySQL/MariaDB is a simple fit; it can be developed locally with XAMPP without buying hosting for the local demonstration.
2. Create the schema and seed the 24 products and initial admin account. Do not seed the demo admin password as a production credential.
3. Add server-side registration, login, logout, and admin authorization. Hash passwords on the server.
4. Move products and admin catalog changes to API endpoints.
5. Move carts and checkout to the API. Make the server recalculate totals and run stock/voucher/order updates in one transaction.
6. Move order tracking and account order history behind ownership-checked endpoints.
7. Move Shop Coins, reward history, vouchers, progression, wishlists, and reviews to the database. Add idempotency checks so refreshing or replaying a game result cannot award coins twice.
8. Decide how to migrate existing browser data. Plain-text passwords should require account re-registration or password reset rather than being imported as-is. Decide separately whether guest carts/orders and guest coin balances should be retained.

## Static verification performed

- 24 JavaScript files passed `node --check`.
- 24 CSS files parsed without stylesheet syntax errors.
- 17 root-level application HTML pages were checked: no missing local script/style/image references and no duplicate IDs were found.
- The archive also contains nested original/source game HTML copies. Some of those are standalone source copies with relative paths that do not resolve from their nested folders; they are not the 17 root-level pages linked by the active Cartcade navigation.
- A live browser walkthrough and actual database connection test were not performed in this audit.

## Recommendation

Proceed with **database schema design and backend setup next**, but do not simply replace `localStorage` calls with SQL in the browser. Add a server/API layer first. The most important items to address early are password handling, real admin authorization, per-user carts, protected order access, and server-side transactional checkout.
