# Cartcade Supabase Final Integration

## What is shared now
- Supabase Auth accounts and profile roles.
- Product catalog and admin product changes.
- Signed-in customer carts.
- Authenticated orders and order item snapshots.
- Database-checked stock deduction at checkout.
- Admin order status changes, cancellation stock restoration, and safe order reopening.
- Shop Coin balance changes and reward history.
- Voucher redemption, use, and account ownership.
- XP, achievements, statistics, and daily mission progress.

## One-time database setup
Open Supabase Dashboard → SQL Editor → New query. Open `sql/cartcade_remaining_supabase_setup.sql`, paste the complete contents, and run it. This migration uses the existing `profiles` and `products` tables and does not replace them.

## Final browser test
1. Start the site with VS Code Live Server and sign in using the existing Cartcade account.
2. Add one product and check `carts` / `cart_items` in Supabase.
3. Place a small test order. Check `cartcade_orders` and confirm the matching `products.stock` decreased.
4. In Admin Dashboard, cancel the order and confirm stock returns. Reopen the order only if there is enough stock.
5. Play a mini-game and check `profiles.coins` and `cartcade_reward_history`.
6. Redeem a voucher and check `cartcade_user_vouchers`. Refresh Cartcade and check the Rewards page.

## Still local
Guest carts, guest orders, guest coin balance, wishlist, recently viewed items, product reviews, and some individual game best-score preferences remain in localStorage. Previously created browser-only orders and vouchers are not automatically inserted into the new shared tables; they remain in that browser's local history. The existing local Shop Coin balance is carried into the account once when the new cloud coin history is still empty. Virtual payment remains a classroom simulation and does not charge real money.

## Security notes
The browser uses only the Supabase publishable key. Never copy a secret or service_role key into the project. RLS protects customer records and database functions verify the signed-in user or admin role. Client-side game scores are still client-submitted, so coin awards are suitable for a school prototype and are not cheat-proof for a public commercial game.
