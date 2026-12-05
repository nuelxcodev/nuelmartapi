# Nuelmart API (v2)

Express + MongoDB API for the Nuelmart storefront. v2 adds HTTP-served product images, an admin API
(product CRUD with image upload, orders, stats, inbox), server-priced checkout and persisted orders.

## Upgrade steps (existing deployment)

1. `npm install` (new deps: `sharp`, `multer`, `helmet`, `compression`, `express-rate-limit`). The old `package-lock.json` was removed because it no longer matched; npm regenerates it.
2. Copy `.env.example` → `.env` and keep your existing values. **New:** `ADMIN_EMAILS`, `UPLOAD_DIR`, optional `STRIPE_WEBHOOK_SECRET`. `CLEINT_URL` (sic) still works; `CLIENT_URL` is the new spelling and accepts several comma-separated origins.
3. Check your product images resolve: `npm run check-images` (add `-- --write` to normalise paths). The 20 original product images now live in `public/images/` and are served at `GET /images/<file>`; existing DB values like `/images/images (15).jpeg` keep working unchanged.
4. Make yourself admin: put your email in `ADMIN_EMAILS`, **or** `npm run make-admin -- you@mail.com`. Sign in on the storefront → *Admin console* appears in the account menu.
5. Run: `npm run dev` / `npm start`.

### Production notes
- **Uploads need persistent storage.** New images are written to `UPLOAD_DIR` (default `./uploads`). On hosts with an ephemeral filesystem (Render/Heroku/Railway free tiers, most containers) uploads disappear on redeploy — mount a persistent disk and point `UPLOAD_DIR` at it, or swap `utils/imageStorage.js` for S3/Cloudinary (it is the only file that touches disk; two functions: `saveImage`, `removeImage`).
- Set `NODE_ENV=production` (enables proxy trust for rate-limiting) and `CLIENT_URL` to your storefront origin.
- Stripe webhook (recommended): endpoint `POST /api/stripe/webhook`, event `payment_intent.succeeded`, put the signing secret in `STRIPE_WEBHOOK_SECRET`. It guarantees an order is fulfilled even if the buyer closes the tab right after paying.

## Security fixes in this release
- **Login accepted any password** (the bcrypt result was ignored). Fixed; wrong email/password now return one generic 401.
- `POST /additem` was public — now admin-only.
- Checkout trusted a client-sent amount. It now takes `{items:[{id,quantity}], shipping}` and prices from the database (cent-accurate), checks stock, and creates a pending order.
- Login now issues a fresh 7-day token (previously a stored token that expired after 1 day was returned forever).
- Helmet, gzip, request-size limit, rate limits on auth/forms, upload type/size limits, password min length (6).
- Deleting a product only removes files this API created (`p-*`), never the shared legacy images.

## Endpoints
Public: `GET /api/getitem` · `GET /api/products` · `GET /api/products/:id` · `GET /api/config` · `GET /api/health` · `POST /api/newsletter` · `POST /api/contact` · auth routes unchanged (`/register /login /Otpverification /resendOTP /reset-password-*`; `/login` and `/Otpverification` now also return `user`)
Customer (Bearer token): `POST /api/checkout` · `POST /api/orders/confirm` · `GET /api/orders/mine`
Admin (Bearer token, admin only): `GET /api/admin/stats` · `POST|PUT|DELETE /api/admin/products[/:id]` (multipart: fields + `images[]`, `imageOrder`) · `GET /api/admin/orders` · `PATCH /api/admin/orders/:id/status` · `GET /api/admin/messages` · `PATCH /api/admin/messages/:id` · `GET /api/admin/subscribers`

Pricing rules (flat shipping fee, free-shipping threshold) come from env and are exposed to the storefront through `GET /api/config`, so the cart and the charge can never disagree.
