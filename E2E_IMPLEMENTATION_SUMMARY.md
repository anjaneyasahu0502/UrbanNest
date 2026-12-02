# E2E Testing Implementation

UrbanNest uses Playwright for signup and authentication end-to-end tests. Mailpit captures OTP messages locally and exposes them through its HTTP API, avoiding external email providers, API keys, and owned-domain requirements.

## Components

- `scripts/start-website.js` starts Mailpit and the backend when `npm start` is run from the repository root.
- `backend/playwright.config.js` starts the backend and, on Windows, starts the bundled Mailpit executable when needed for E2E tests.
- `backend/tests/e2e/helpers/email-helper.js` creates unique `example.test` recipients, retrieves OTP messages from Mailpit, and cleans up only each test recipient's messages.
- `.github/workflows/e2e-tests.yml` runs MongoDB and Mailpit service containers for CI.
- `E2E_TESTING_GUIDE.md` documents setup and troubleshooting.

## Local usage

Configure `backend/.env`:

```env
EMAIL_HOST=127.0.0.1
EMAIL_PORT=1025
EMAIL_USER=
EMAIL_PASSWORD=
MAILPIT_API_URL=http://127.0.0.1:8025
```

Run the E2E suite:

```powershell
npm --prefix backend run test:e2e
```

On Windows, Playwright starts the repository's bundled Mailpit executable bound to localhost. Elsewhere, start Mailpit separately with the same loopback bind. Its SMTP and web/API ports are `1025` and `8025`.
