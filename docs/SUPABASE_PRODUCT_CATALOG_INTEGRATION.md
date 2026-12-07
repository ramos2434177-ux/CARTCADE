# Cartcade Supabase Product Catalog Integration

## Included
- Storefront product pages now load the active product catalog from Supabase.
- Homepage, Shop, Product Details, Cart, Checkout, Price Guess, and order confirmation wait for the catalog load before rendering product-dependent content.
- Admin product add/edit operations now write to `public.products`.
- Admin product removal uses a soft delete (`is_active = false`) so existing references are retained.
- The old local catalog remains as a fallback if the Supabase request fails.

## Database requirements
This update uses the `public.products` table created in the earlier setup, including `sale_price`, `image_url`, `features`, and `is_active`. It also relies on the product Row Level Security policies already created. No additional SQL query is required for this stage.

## Still local
Cart contents, checkout validation, orders, payment/delivery updates, Shop Coins, vouchers, wishlists, reviews, and game progression are not migrated by this update. Product stock is displayed from Supabase, but stock deduction during checkout will be migrated with the order/checkout stage.

## Testing notes
JavaScript syntax and local product mapping behavior were checked. This environment cannot sign in to the user's live Supabase project, so live database reads and admin writes must still be tested in the user's browser.
