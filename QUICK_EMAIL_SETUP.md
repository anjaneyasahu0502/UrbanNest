# Quick Email OTP Setup

## Local testing

On Windows, run `npm start` from the repository root. Mailpit captures signup and password-reset emails locally at http://localhost:8025. No Twilio credentials are needed for local testing.

## Real email delivery with SendGrid

1. Verify a sender address in SendGrid.
2. Create an API key with Mail Send permission.
3. Add these values to `backend/.env`:

```env
SENDGRID_API_KEY=your_sendgrid_api_key
SENDGRID_FROM_EMAIL=your_verified_sender@example.com
SENDGRID_FROM_NAME=UrbanNest
```

The app manages OTP generation and verification; SendGrid only delivers the email. Restart the backend and register using an email address you can access. Keep the API key private.

## Troubleshooting

- Check the backend output for email delivery errors; OTPs are not logged to the console.
- Verify the SendGrid API key and sender address, or confirm local Mailpit is running on ports `1025` and `8025`.
- E2E signup tests use Mailpit automatically, even if Twilio credentials are configured.

See [EMAIL_SETUP_GUIDE.md](./EMAIL_SETUP_GUIDE.md) for details.
