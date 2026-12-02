# Signup and Email OTP Testing

## Local browser test

On Windows, start UrbanNest from the repository root:

```powershell
npm start
```

The startup script launches Mailpit on SMTP port `1025` and its inbox/API on port `8025`. Register using a test email address, then view the captured signup code at http://localhost:8025. No Twilio credentials or phone number are needed for local testing.

If Mailpit is not started automatically, launch the bundled executable:

```powershell
.\mailpit-windows-amd64\mailpit.exe --listen 127.0.0.1:8025 --smtp 127.0.0.1:1025 --disable-version-check
```

## Real email delivery

Verify a sender address in SendGrid, create an API key with Mail Send permission, and set these in `backend/.env`:

```env
SENDGRID_API_KEY=your_sendgrid_api_key
SENDGRID_FROM_EMAIL=your_verified_sender@example.com
SENDGRID_FROM_NAME=UrbanNest
```

Restart the backend and register with an email address you can access. Keep the API key private. For local tests, Playwright overrides SendGrid configuration and sends messages to Mailpit.

## Validation cases

- Duplicate username or email is rejected.
- Password mismatch is rejected.
- A correct, unexpired email OTP completes registration.
- Invalid or expired signup OTP removes the incomplete account.
- Resending sends a new email OTP.
- Login is blocked until verification succeeds.

Run automated tests:

```powershell
npm --prefix backend test
npm --prefix backend run test:e2e
```

The E2E tests require the configured MongoDB database and Playwright Chromium.
