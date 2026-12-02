# Email Setup for OTP Verification

UrbanNest generates and verifies signup and password-reset email codes. In production, SendGrid delivers the email.

## Production setup with SendGrid

1. Verify your sender email address or domain in SendGrid.
2. Create a SendGrid API key with Mail Send access.
3. Add these values to `backend/.env`:

```env
SENDGRID_API_KEY=your_sendgrid_api_key
SENDGRID_FROM_EMAIL=your_verified_sender@example.com
SENDGRID_FROM_NAME=UrbanNest
```

The SendGrid API key must have Mail Send permission. The app creates a six-digit OTP, stores it with a 10-minute expiry, verifies it on submission, and sends a simple HTML/text message. A SendGrid Dynamic Template is not required for this direct-send setup.

## Local testing with Mailpit

Mailpit captures email locally without delivering it to a real inbox. On Windows, `npm start` starts the bundled Mailpit instance. Configure:

```env
EMAIL_HOST=127.0.0.1
EMAIL_PORT=1025
MAILPIT_API_URL=http://127.0.0.1:8025
```

View captured messages at http://localhost:8025. Playwright also overrides email configuration to use Mailpit, so E2E tests will not send real emails even when Twilio credentials are configured.

## Troubleshooting

- For SendGrid, confirm the API key has Mail Send permission and the sender address is verified.
- For local testing, confirm Mailpit is running on SMTP port `1025` and API port `8025`.
- Check the backend output for email delivery errors. OTPs are not printed to the console.

See [E2E_TESTING_GUIDE.md](./E2E_TESTING_GUIDE.md) for running browser tests.
