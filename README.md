# UrbanNest - India's Premier Urban Accommodation Platform

Modern full-stack platform for urban accommodations across India, featuring AI-powered travel assistance.

Quick start:

```bash
npm install
npm run seed           # populate sample listings
npm run create:admin   # create/update the admin account
npm start
```

On Windows, `npm start` starts Mailpit when needed, starts the backend, and opens http://localhost:8081 in your default browser. Log in with the admin account created by `npm run create:admin`, using its username or email.

## Features

### 🏙️ Urban Accommodations
- Browse properties in major Indian cities
- Advanced search with AI-powered suggestions
- Real-time availability and booking
- Secure payment integration with Stripe

### 🤖 Sahayata AI Assistant
- Groq-powered chatbot for travel guidance
- Information about Indian cities, cuisine, and culture
- IT hubs and business district details
- Tourist attractions and local insights

### ✉️ Email Verification
- Secure signup with email OTP through Twilio Email
- 6-digit codes with unique digits
- 10-minute expiry for security

### 🎨 Indian-Themed Design
- Bootstrap with Indian color palette
- Saffron, white, and green accents
- Cultural elements and icons
- Responsive and modern UI

## Signup with OTP Verification

Signup verifies the user's email address with a code. Phone numbers are not collected.

### Features
- **Email Verification**: Users receive a 6-digit OTP via Twilio Email
- **Email Password Reset**: Password-reset codes use the same email service
- **OTP Expiry**: OTPs expire after 10 minutes
- **Resend Functionality**: Users can request new OTPs if needed
- **Cross-linking**: Easy navigation between Sign In and Sign Up pages

### Setup for OTP Services

#### Local email testing with Mailpit
Mailpit captures signup verification and password-reset emails locally, so you do not need a public domain, SMTP account, or API key for local testing.

On Windows, start the bundled Mailpit executable:
```powershell
.\mailpit-windows-amd64\mailpit.exe --listen 127.0.0.1:8025 --smtp 127.0.0.1:1025 --disable-version-check
```

The bind addresses keep Mailpit accessible only from this computer. The version check is optional and disabled here to avoid its GitHub rate-limit request. Set these values in `backend/.env`:
```env
EMAIL_HOST=127.0.0.1
EMAIL_PORT=1025
MAILPIT_API_URL=http://127.0.0.1:8025
```

Open http://localhost:8025 to view captured messages. Playwright also starts the bundled executable automatically on Windows when it is not already running.

#### Email verification with SendGrid
1. Verify a sender email address in SendGrid.
2. Add the SendGrid API key and verified sender to `backend/.env`:
```env
SENDGRID_API_KEY=your_sendgrid_api_key
SENDGRID_FROM_EMAIL=your_verified_sender@example.com
SENDGRID_FROM_NAME=UrbanNest
```

The app generates and verifies the six-digit OTP; SendGrid delivers it. Keep the API key private and restart the backend after changing `.env`.

### User Registration Flow
1. User fills signup form with username, email, and password
2. System sends a verification code through SendGrid
3. User enters the email code on the verification page
4. Upon successful verification, account is activated
5. User can now sign in with their credentials

Password-reset codes are sent to the same email address.

Environment variables
- `MONGO_URL` — MongoDB Atlas connection string. The backend currently uses the existing Atlas `test` database; add `/test` before the query string in the URI.
- `GROQ_API_KEY` — Groq AI API key for AI-powered live search suggestions and Sahayata chatbot.
- `GROQ_MODEL` — optional Groq model name, defaults to `openai/gpt-oss-120b`.
- `PEXELS_API_KEY` — optional Pexels API key used by the seeder to fetch real images for generated listings. If unset, the seeder falls back to bundled sample images. Run `npm --prefix backend run images:pexels` to refresh photos for existing listings.
- `npm --prefix backend run import:india-listings` — safely imports or updates the 1,000 sale listings in `listings/indian_house_prices.csv`, reusing Pexels photos per locality. It adds records without deleting existing listings.
- `npm --prefix backend run reset:users` — permanently removes non-admin users and their bookings/reviews, detaches their listing ownership, and preserves admin accounts.
- `SEED_LISTING_COUNT` — optional number of generated listings for `npm run seed` (max supported by curated places list).
- `STRIPE_SECRET` — your Stripe secret key (optional). When set, checkout will redirect users to Stripe for payment.
- `STRIPE_WEBHOOK_SECRET` — optional webhook signing secret for `checkout.session.completed` verification.
- `SENDGRID_API_KEY`, `SENDGRID_FROM_EMAIL` — production SendGrid credentials and verified sender
- `SENDGRID_FROM_NAME` — optional sender display name (defaults to UrbanNest)
- `EMAIL_HOST`, `EMAIL_PORT` — local Mailpit SMTP settings; real email delivery uses SendGrid

## Deploying on Render

1. Push the repository to GitHub and create a Blueprint in Render using the root `render.yaml`.
2. Provide `MONGO_URL`, `GROQ_API_KEY`, `SENDGRID_API_KEY`, and `SENDGRID_FROM_EMAIL` when prompted. Set optional Stripe, Pexels, and Cloudinary credentials if those features are needed.
3. After the first deploy, set `FRONTEND_ORIGIN` to the exact Render service URL.

The Blueprint deploys the Express backend from `backend/` on Render's free plan. Local `.env` files are not uploaded. Render's free filesystem is ephemeral, so configure Cloudinary if uploaded listing images must persist across deploys or restarts.

Running tests
- `npm test` will run the Jest test suite (includes a basic smoke test).
- `npm --prefix backend run test:e2e` will run Playwright E2E tests for signup and authentication flows.
- `npm --prefix backend run test:e2e:ui` will open Playwright's interactive UI for debugging tests.
- `npm --prefix backend exec -- playwright install chromium` installs the browser required by E2E tests.

## E2E Testing

Signup E2E tests use Mailpit to capture email OTPs, so they do not require Twilio credentials or send real email.

### Quick Start
```bash
# On Windows, Playwright starts the bundled Mailpit binary automatically.
# On other platforms, start Mailpit separately, then run:
npm --prefix backend run test:e2e

# Interactive mode (recommended)
npm --prefix backend run test:e2e:ui
```

Mailpit uses SMTP port `1025` and its web/API port `8025`. Configure `backend/.env` with `EMAIL_HOST=127.0.0.1`, `EMAIL_PORT=1025`, and `MAILPIT_API_URL=http://127.0.0.1:8025` for local signup and password-reset emails. On non-Windows systems, install/start Mailpit separately before running tests.

See [E2E_TESTING_GUIDE.md](./E2E_TESTING_GUIDE.md) for detailed instructions.

Image uploads
- Uploaded images are stored locally under `public/uploads/` by default using `multer`. Add a file when creating or editing a listing.

Live search
- The navbar search uses Groq to interpret city and country queries in real time.
- If `GROQ_API_KEY` is not set, the app falls back to local keyword matching.

API-generated seed listings
- `npm run seed` now generates listings across many real cities/countries via Groq.
- If API generation fails or no `GROQ_API_KEY` is present, it falls back to static local sample listings.

Stripe webhooks
- If you configure `STRIPE_WEBHOOK_SECRET`, expose `/webhooks/stripe` to Stripe and it will be used to confirm payments.

Notes
- After pulling changes, run `npm install` to install project dependencies (`nodemailer`).
- This project is a demo and lacks production-ready hardening — secure secrets, enable HTTPS, and configure persistent image storage for production.
=======

