# E2E Testing Guide

## Overview

Playwright tests cover signup and authentication flows. Signup and password-reset OTP emails are captured by Mailpit; no Twilio credentials or real email delivery are needed.

## Prerequisites

- Node.js 22 or later and installed project dependencies
- MongoDB Atlas configured in `backend/.env` as `MONGO_URL` (the existing UrbanNest collections are in database `test`)
- Playwright Chromium installed:

```powershell
npm --prefix backend exec -- playwright install chromium
```

## Mailpit setup

The repository includes a Windows Mailpit executable at `mailpit-windows-amd64\mailpit.exe`. On Windows, `npm start` and Playwright start it automatically when needed, and reuse an existing instance if one is already running.

If you start the backend outside `npm start`, you can run Mailpit manually from the repository root:

```powershell
.\mailpit-windows-amd64\mailpit.exe --listen 127.0.0.1:8025 --smtp 127.0.0.1:1025 --disable-version-check
```

Mailpit listens on SMTP port `1025` and web/API port `8025`. View captured messages at http://localhost:8025.
The explicit loopback bind prevents other devices on the network from reaching the local inbox/API.

Configure these values in `backend/.env`:

```env
EMAIL_HOST=127.0.0.1
EMAIL_PORT=1025
MAILPIT_API_URL=http://127.0.0.1:8025
```

No email account or domain is required. On Linux/macOS, install and start Mailpit separately before running email tests; CI starts Mailpit as a service container.

## SendGrid setup for real email

Verify a sender address in SendGrid and create an API key with Mail Send permission. Add these values to `backend/.env`:

```env
SENDGRID_API_KEY=your_sendgrid_api_key
SENDGRID_FROM_EMAIL=your_verified_sender@example.com
SENDGRID_FROM_NAME=UrbanNest
```

SendGrid delivers the code; the application generates and verifies it. A Dynamic Template or Twilio Verify Service is not needed. Keep the API key private and restart the backend after changing configuration.

## Prepare the app

Set `MONGO_URL` in `backend/.env` to your Atlas connection string, with `/test` as its database path. Create the test admin account in that Atlas database if the selected tests require it:

```powershell
npm --prefix backend run create:admin
```

## Run tests

```powershell
npm --prefix backend run test:e2e
```

Interactive mode:

```powershell
npm --prefix backend run test:e2e:ui
```

Run one file:

```powershell
npm --prefix backend exec -- playwright test tests/e2e/signup.spec.js
```

The Playwright configuration starts the backend using `npm start`. `BASE_URL` and `PORT` can override the default server URL and port.

## Email helper

The signup E2E tests generate unique test email addresses, use Mailpit to capture the OTP, and clean up their test users. Playwright overrides the email settings to use local Mailpit even if Twilio credentials are present in `backend/.env`.

An unverified signup is deleted if email delivery fails or the submitted code is invalid or expired. After such a failure, the user must register again.

`MAILPIT_API_URL` can override the API root URL; the default is `http://127.0.0.1:8025`.

## CI

The GitHub Actions workflow starts MongoDB and Mailpit service containers, installs Chromium, creates the admin account, and runs the same Playwright tests. No Twilio credentials are required for E2E tests.

## Troubleshooting

### Tests cannot connect to Mailpit

- Confirm Mailpit is running.
- Confirm SMTP port `1025` and API port `8025` are available.
- Check that `MAILPIT_API_URL` points to the Mailpit web/API address, not the SMTP port.
- On Windows, try launching the bundled executable manually and open http://localhost:8025.

### No signup email arrives

- For production, confirm the SendGrid API key is set and the sender email address is verified.
- For local development, confirm Mailpit is running and `EMAIL_HOST=127.0.0.1`, `EMAIL_PORT=1025` are configured.
- Check the backend output for email delivery errors.

### Browser not found

```powershell
npm --prefix backend exec -- playwright install chromium
```

### MongoDB Atlas connection failed

Verify the Atlas cluster is running, your IP is allowed in Atlas Network Access, the database username/password are correct and URL-encoded, and `MONGO_URL` in `backend/.env` ends with `/test` before any query options.
