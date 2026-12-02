# UrbanNest Resume Interview Notes

Keep the examples tied to what this project actually does. Scale-up answers below are future improvements, not claims about features already built.

## Resume line 1

> Built a full-stack accommodation platform with authentication, role-based access, and listing, booking, and review modules.
>
> Node.js, Express.js, MongoDB, EJS, Passport.js

### Plain-English meaning

- **Full-stack** — I worked across the web app's server, database, and rendered pages.
- **Accommodation platform** — users can browse places to stay and use related features.
- **Authentication** — users register and sign in; Passport checks credentials and keeps a signed-in session.
- **Role-based access** — regular users and admins have different permissions; for example, listing management is admin-only.
- **Listing, booking, and review modules** — separate parts of the app handle property details, reservation requests, and guest feedback.
- **Node.js / Express.js** — the JavaScript runtime and web framework that handle server routes.
- **MongoDB** — stores users, listings, bookings, and reviews.
- **EJS** — renders server-side HTML pages.
- **Passport.js** — handles local username/password authentication.

### How I did it

1. Defined MongoDB models for users, listings, bookings, and reviews.
2. Built Express routes and EJS pages for browsing and managing those records.
3. Added Passport login with sessions, plus middleware for sign-in, admin, and ownership checks.
4. Connected records with database references, such as a booking's user and listing.

### Scale-it question

**Bottleneck:** listing searches and database reads slow down as records grow. **Fix:** add indexes for common filters, pagination, and caching for popular reads. **Tradeoff:** indexes use storage and slow some writes; caches can briefly show stale data.

### Bugs and failures

- **Login fails:** check Passport's strategy, password hash comparison, session cookie, and database connection.
- **A user can access the wrong record:** verify the route's sign-in and ownership/role middleware, then test as both user and admin.
- **Pages show missing or outdated data:** inspect the query, populated references, and saved model fields.

### HR-friendly one-liner

“I built the core accommodation app end to end: users, listings, bookings, and reviews, with login and admin permissions.”

## Resume line 2

> Implemented email OTP verification and booking workflows with date-availability checks, dynamic pricing, and database-backed records.

### Plain-English meaning

- **Email OTP verification** — registration sends a one-time code by email; the code expires after ten minutes.
- **Booking workflows** — a signed-in user selects check-in and check-out dates and submits a booking.
- **Date-availability checks** — the server compares the requested dates with saved bookings and rejects overlapping dates.
- **Dynamic pricing** — the total changes with the number of nights and the applicable GST rate.
- **Database-backed records** — booking details, including user, listing, dates, and total, are saved in MongoDB.

### How I did it

1. Generated an OTP, saved it with an expiry on the user record, and sent it through the email service.
2. Checked the OTP before marking the account verified; handled invalid, expired, and resend cases.
3. Validated booking dates and compared them against existing bookings for that listing.
4. Calculated nights and GST, then saved the booking. Stripe checkout is an optional path when configured.

### Scale-it question

**Bottleneck:** checking every booking and two users booking the same dates at once. **Fix:** query only date-overlapping records, index listing/date fields, and make availability plus booking creation atomic. **Tradeoff:** atomic reservations add implementation complexity and may briefly hold or reject contested dates.

### Bugs and failures

- **OTP email is missing:** check email configuration, delivery errors, and expiry; test resend and invalid-code paths.
- **Wrong date or total:** test same-day, reversed, and multi-night ranges; check timezone handling, night count, and GST boundaries.
- **Two overlapping bookings get through:** reproduce with simultaneous requests; enforce availability at the database/transaction level, not only in application checks.

### HR-friendly one-liner

“I added expiring email verification and a booking flow that checks date conflicts, calculates the stay total, and saves each booking.”

## Resume line 3

> Integrated Groq Llama 3.3-70B for Sahayata, an AI travel assistant, and created Playwright E2E tests for authentication workflows.

### Plain-English meaning

- **Integrated Groq Llama 3.3-70B** — the server sends a travel question to Groq's API using the configured Llama model and returns its answer.
- **Sahayata, an AI travel assistant** — the assistant is prompted to help with Indian cities, travel, food, transport, and local tips.
- **Playwright E2E tests** — browser tests exercise real user journeys across pages and server responses, rather than testing only a single function.
- **Authentication workflows** — the tests cover signup, OTP verification, login, logout, and common error cases.

### How I did it

1. Built a Sahayata page and an Express endpoint to receive a user's question.
2. Sent the prompt to Groq's chat-completions API with the chosen model and assistant instructions.
3. Returned the answer to the page and handled missing API configuration and API errors.
4. Wrote Playwright browser tests for signup/verification/login/logout and cases such as duplicate email and invalid OTP.

### Scale-it question

**Bottleneck:** slow or rate-limited AI calls and tests that depend on live email/API services. **Fix:** add timeouts, usage limits, and caching where safe; use a controlled test email/API substitute in CI. **Tradeoff:** caching can make advice less current, and test substitutes do not cover every live-provider issue.

### Bugs and failures

- **Assistant returns an error or no answer:** check API key/model configuration, HTTP status, response shape, and network timeout.
- **Assistant is slow or hits a quota:** inspect request timing and provider limits; cap request size and handle rate limits clearly.
- **Browser test fails intermittently:** inspect the Playwright trace, server logs, and email wait; use stable selectors and wait for specific page state instead of fixed delays.

### HR-friendly one-liner

“I connected Sahayata to Groq for travel answers and used Playwright to verify the main signup and login journeys in a browser.”

## Tools and testing

- **Git** — used to track source changes, maintain branches, review history, and manage commits for the application. It is the local version-control tool behind the project's development workflow.
- **GitHub** — used to host the repository and run automation through GitHub Actions. The workflows install dependencies, execute tests, start MongoDB for E2E tests, install Chromium, and upload Playwright reports on success or failure.
- **Playwright** — used for browser-level end-to-end testing. It opens Chromium, runs signup and authentication journeys against the Express app, captures traces/screenshots/videos on failures, retries CI runs, and verifies real page behavior end to end.
- **Vitest** — a JavaScript/TypeScript testing framework that could be used for fast unit and component tests. It is **not currently the test runner used by this project**; UrbanNest currently uses Jest with Supertest for its HTTP-level unit/integration tests.
- **pytest** — a Python testing framework used for Python unit and integration tests. It is **not used in this Node.js/Express project**, which does not currently have a Python test suite.

### Testing interview answer

UrbanNest uses **Jest and Supertest** for backend HTTP tests, **Playwright** for browser E2E tests, **Git** for source control, and **GitHub Actions** for CI. Vitest and pytest are not part of the current implementation, but Vitest could fit a JavaScript frontend test suite and pytest could fit a future Python service or Python test suite.

## Quick-recall cheat sheet

| Resume claim | Recall this |
|---|---|
| Full-stack platform | **Models → Express routes → EJS pages → Passport sessions and role checks.** |
| Email OTP | **Generate → save with 10-minute expiry → email → verify.** |
| Booking | **Validate dates → reject overlap → calculate nights plus GST → save.** |
| Scale bookings | **Indexed overlap query + atomic reservation; tradeoff is complexity/contention.** |
| Sahayata | **Travel prompt → Groq chat API → answer; handle missing key and provider errors.** |
| Playwright | **Browser journeys for signup, verification, login/logout, and failure cases.** |
| Git/GitHub | **Git tracks and branches source changes; GitHub Actions runs and reports CI tests.** |
| Vitest/pytest | **Vitest and pytest are not current UrbanNest runners; Jest/Supertest and Playwright are.** |
| Debug mindset | **Reproduce → inspect request/logs/database or trace → fix the root cause → retest edge cases.** |
