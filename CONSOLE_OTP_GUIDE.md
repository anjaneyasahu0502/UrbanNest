# Email OTP Setup with SendGrid

UrbanNest generates six-digit signup and password-reset codes and sends them through SendGrid. Codes expire after 10 minutes. Phone numbers are not collected, and OTPs are not printed to the server console.

## Configure SendGrid

1. Verify your sender address or domain in SendGrid.
2. Create an API key with Mail Send access.
3. Add these values to `backend/.env`:

```env
SENDGRID_API_KEY=your_sendgrid_api_key
SENDGRID_FROM_EMAIL=your_verified_sender@example.com
SENDGRID_FROM_NAME=UrbanNest
```

This direct SendGrid integration does not need Twilio Verify or a Dynamic Template. The application stores the OTP and expiry in the pending user record, then verifies the submitted code itself. Keep the API key private and restart the backend after changing `.env`.

## Local email testing

Mailpit captures signup and password-reset emails locally at http://localhost:8025 and does not forward them to a real inbox. Configure `EMAIL_HOST=127.0.0.1` and `EMAIL_PORT=1025` in `backend/.env`, then start UrbanNest with `npm start` from the repository root.
