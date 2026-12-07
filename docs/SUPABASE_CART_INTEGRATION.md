# Cartcade Supabase Cart Integration

## Included
- Signed-in customers' cart rows are stored in `public.carts` and `public.cart_items`.
- The existing `cartcade_cart` localStorage key remains the page-facing cache so the current cart UI and game/product scripts do not need a redesign.
- A guest cart remains local. When a customer signs in for the first time, the guest cart is copied to their cloud cart if the cloud cart is empty.
- Existing cloud cart contents take priority over a stale local cache.
- Cart data is separated by Supabase user ID. A cached cart from another account is not reused when switching accounts.
- Cart changes are queued and synced to Supabase.

## Database requirements
This update uses the `public.carts` and `public.cart_items` tables and their Row Level Security policies created in the previous SQL setup. No additional SQL is required for this stage.

## Still local / not yet migrated
- Checkout still creates orders and updates product stock in localStorage. Do not treat it as a shared online checkout yet.
- Orders and order history are not yet written through a protected database transaction.
- Vouchers, Shop Coins, game scores, reviews, wishlists, and progression still use the existing local storage implementation unless another integration stage explicitly migrates them.

## Browser test
1. Sign in to Cartcade.
2. Add a product to the cart.
3. Open Supabase Table Editor and inspect `carts` and `cart_items`.
4. Confirm a cart row exists for the signed-in profile and the matching product/quantity appears in `cart_items`.
5. Refresh Cartcade and confirm the cart still appears.

JavaScript syntax and script ordering were checked in this update. A live write against the user's project must be verified in their browser.
