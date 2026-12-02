# Signup Email OTP

UrbanNest verifies new accounts by email. Signup does not ask for a phone number. The app generates and checks verification and password-reset codes; SendGrid delivers them in production.

## Flow

1. The user submits a username, email address, and password.
2. UrbanNest stores a pending account, generates a six-digit code, and emails it to the address.
3. The code expires after 10 minutes and can be resent.
4. A correct code marks the email verified and enables login.

If delivery fails, or the pending account submits an invalid or expired code, the incomplete account is removed and registration must be restarted.

## SendGrid configuration

Verify a sender address in SendGrid, create an API key with Mail Send permission, then set these values in `backend/.env`:

```env
SENDGRID_API_KEY=your_sendgrid_api_key
SENDGRID_FROM_EMAIL=your_verified_sender@example.com
SENDGRID_FROM_NAME=UrbanNest
```

No Twilio Verify Service or SendGrid Dynamic Template is required for this direct SendGrid integration. Keep the API key private.

## Local development and tests

Mailpit captures verification and password-reset emails locally without sending real email. On Windows, `npm start` starts the bundled Mailpit instance. Configure:

```env
EMAIL_HOST=127.0.0.1
EMAIL_PORT=1025
MAILPIT_API_URL=http://127.0.0.1:8025
```

Run backend tests with `npm --prefix backend test` and browser tests with `npm --prefix backend run test:e2e`. The browser tests use Mailpit even if Twilio credentials are present.

## Routes

- `GET /auth/register` and `POST /auth/register`: collect registration details and send an email OTP.
- `GET /auth/verify-otp` and `POST /auth/verify-otp`: display and verify the signup code.
- `POST /auth/resend-otp`: send a replacement signup code.
- Password-reset OTPs use the same email provider.
