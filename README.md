# Verma Admin (separate website)

Own project, own Vercel URL (example: `https://verma-admin.vercel.app`). The customer website never links here.

## 1. Supabase
1. SQL Editor → run `supabase/admin_setup.sql` (the main site's `payment_hardening.sql` must be run first).
2. Authentication → Users → **Add user** → your email + strong password → tick *Auto Confirm*.
3. Make that user admin (SQL Editor):
   `insert into admin_users(user_id) select id from auth.users where email='YOUR@EMAIL';`
4. Authentication → Sign In / Providers: *Email* must be ON (customers keep using Google; admin access exists only for emails in `admin_users`).
5. Authentication → MFA: *TOTP* must be enabled (default ON).

## 2. Vercel (new project from this folder / repo)
Framework: Vite. Environment variables:
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (same as main site)
- `SUPABASE_SERVICE_ROLE_KEY` (server only; the `sb_secret_…` key)
- optional `ADMIN_ALLOWED_IPS` = your IPs, comma separated (only these IPs can log in)

## 3. First login
Open the admin URL → log in → scan the QR with Google Authenticator → done. Every login after that asks the 6-digit code.

## 4. Optional but strongest: `supabase/enforce_mfa.sql`
Run only after the first successful login and when everything works. The database then refuses admin actions for any session without the 6-digit code.

## Protection built in
- Password is checked on the server: 5 wrong tries per email and 20 per IP in 15 minutes, then locked for 15 minutes.
- Same message for wrong email, wrong password and non-admin (no hints).
- Mandatory authenticator code (TOTP). Gateway keys and admin management work only after the code.
- Razorpay secrets are never sent to the browser.
- Auto logout after 15 minutes idle; session ends when the tab closes.
- Strict security headers, no search-engine indexing, activity log of every change and login.
