# Cartcade Supabase Authentication Integration

## What changed in this update

- Added the Supabase JavaScript client to the active Cartcade pages.
- Added `js/supabase-config.js` using the project's base URL and publishable key.
- Added `js/supabase-auth.js` for session restore, registration, login, and logout.
- Updated the login and registration pages to use Supabase Auth instead of checking passwords in `cartcade_users`.
- Updated the Admin Portal to verify the signed-in account's `profiles.role` from Supabase. The old hard-coded admin portal username/password has been removed.
- Kept the current Cartcade page layouts, styles, and feature scripts.

## One-time profile update SQL

To keep the existing Account page's username editor working with Supabase, run `docs/sql/update_my_username.sql` once in the Supabase SQL Editor. This function lets the signed-in user update only their own username; it does not allow role or coin changes.

## Local testing

1. Extract the `CARTCADE` folder.
2. Open that folder in Visual Studio Code.
3. Start Live Server from `index.html`.
4. Use the Live Server address `http://127.0.0.1:5500/` (or update Supabase Authentication URL Configuration if Live Server uses a different port).
5. Open `login.html` and sign in with the Supabase administrator email and password created through the invitation flow.
6. Open `admin.html`. The dashboard should open only when the signed-in account has `role = 'admin'` in `public.profiles`.
7. Test registration with a separate email address. With email confirmation enabled, Supabase sends a confirmation email and returns the user to `login.html`.

## Important migration status

This is the authentication stage only. These features have **not** yet been switched to Supabase database reads/writes:

- Product catalog and admin product edits
- Shopping carts
- Checkout, orders, and order tracking
- Shop Coins, reward history, and vouchers
- Game scores and progression
- Wishlists, recently viewed products, and reviews

Those features continue to use the existing browser `localStorage` code for now. The matching Supabase tables were created as preparation, but the database is not yet the source of truth for those features. Do not describe the full e-commerce system as cloud-connected until those migrations and tests are completed.

## Existing local accounts

Old browser accounts in `cartcade_users` are not automatically imported. New customer accounts must be created through the Supabase registration page. The old local account records are left in the browser for now; their plaintext passwords are not used by the new login flow.

## Configuration and security

- `js/supabase-config.js` contains the project URL and publishable key. A publishable key is intended for browser use.
- Never put a Supabase Secret key or `service_role` key in frontend files.
- Keep Row Level Security enabled. Database authorization must rely on RLS policies and server-side/database validation, not on cached browser profile values.
- The account profile cache in localStorage is only used to keep the existing interface working while the rest of the data migration is completed.
- Developer Tools remains a local browser-side testing utility and is not an authorization boundary.
