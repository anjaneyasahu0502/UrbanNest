const { test, expect } = require('@playwright/test');
const { EmailHelper } = require('./helpers/email-helper');
const { SignupHelper } = require('./helpers/signup-helper');

test.describe('Signup with email OTP verification', () => {
  let emailHelper;
  let signupHelper;
  let testInbox;
  let testUsername;

  test.beforeAll(async () => {
    emailHelper = new EmailHelper();
    signupHelper = new SignupHelper();
    await signupHelper.connect();
  });

  test.beforeEach(async () => {
    const timestamp = Date.now();
    testInbox = emailHelper.generateTestEmail();
    await emailHelper.registerInbox(testInbox);
    testUsername = `testuser${timestamp}`;
  });

  test.afterEach(async () => {
    if (testInbox) {
      await signupHelper.cleanupTestUser(testInbox);
      await emailHelper.cleanupInbox(testInbox);
    }
  });

  test.afterAll(async () => {
    await signupHelper.close();
  });

  test('should complete full signup flow with email OTP', async ({ page }) => {
    // Step 1: Navigate to registration page
    await page.goto('/auth/register');
    await expect(page).toHaveURL(/.*\/auth\/register/);
    await expect(page.locator('h1')).toContainText('Create Account');
    await expect(page.locator('input[name="phone"]')).toHaveCount(0);

    // Step 2: Fill registration form
    await page.fill('input[name="username"]', testUsername);
    await page.fill('input[name="email"]', testInbox);
    await page.fill('input[name="password"]', 'Str0ng!Pass#99');
    await page.fill('input[name="confirmPassword"]', 'Str0ng!Pass#99');

    // Step 3: Submit registration form
    await page.getByRole('button', { name: 'Sign Up' }).click();

    // Step 4: Should redirect to OTP verification page
    await expect(page).toHaveURL(/.*\/auth\/verify-otp/, { timeout: 10000 });
    await expect(page.locator('h1')).toContainText('Verify Your Account');

    const emailOTP = await emailHelper.waitForOTP(testInbox);
    await page.fill('input[name="emailOTP"]', emailOTP);

    // Step 7: Submit OTP verification
    await page.getByRole('button', { name: 'Verify & Complete Registration' }).click();

    // Step 8: Should redirect to login page with success message
    await expect(page).toHaveURL(/.*\/auth\/login/, { timeout: 10000 });
    
    // Check for success message
    const successMessage = page.locator('section .alert-success');
    await expect(successMessage).toBeVisible();
    await expect(successMessage).toContainText(/Registration successful|Please log in/i);

    // Step 9: Login with new credentials
    await page.fill('input[name="username"]', testUsername);
    await page.fill('input[name="password"]', 'Str0ng!Pass#99');
    await page.getByRole('button', { name: 'Sign In' }).click();

    // Step 10: Should be logged in and redirected to listings
    await expect(page).toHaveURL(/.*\/listings/, { timeout: 10000 });
    
    // Verify user is logged in (check for logout button or user menu)
    const userMenu = page.locator('#userDropdown');
    await expect(userMenu).toBeVisible();
    await expect(userMenu).toContainText(testUsername);
  });

  test('should show error for duplicate email', async ({ page }) => {
    // First, create a user
    await page.goto('/auth/register');
    await page.fill('input[name="username"]', testUsername);
    await page.fill('input[name="email"]', testInbox);
    await page.fill('input[name="password"]', 'Str0ng!Pass#99');
    await page.fill('input[name="confirmPassword"]', 'Str0ng!Pass#99');
    await page.getByRole('button', { name: 'Sign Up' }).click();

    // Wait for redirect to OTP page
    await expect(page).toHaveURL(/.*\/auth\/verify-otp/);

    // Go back and try to register with same email
    await page.goto('/auth/register');
    await page.fill('input[name="username"]', `${testUsername}2`);
    await page.fill('input[name="email"]', testInbox); // Same email
    await page.fill('input[name="password"]', 'Str0ng!Pass#99');
    await page.fill('input[name="confirmPassword"]', 'Str0ng!Pass#99');
    await page.getByRole('button', { name: 'Sign Up' }).click();

    // Should show error message
    const errorMessage = page.locator('section .alert-danger');
    await expect(errorMessage).toBeVisible();
    await expect(errorMessage).toContainText(/Email already registered/i);
  });

  test('should show error for password mismatch', async ({ page }) => {
    await page.goto('/auth/register');
    await page.fill('input[name="username"]', testUsername);
    await page.fill('input[name="email"]', testInbox);
    await page.fill('input[name="password"]', 'Str0ng!Pass#99');
    await page.fill('input[name="confirmPassword"]', 'DifferentPass123');
    await page.getByRole('button', { name: 'Sign Up' }).click();

    // Should show error message
    const errorMessage = page.locator('section .alert-danger');
    await expect(errorMessage).toBeVisible();
    await expect(errorMessage).toContainText(/Passwords do not match/i);
  });

  test('should show error for invalid OTP', async ({ page }) => {
    // Register user
    await page.goto('/auth/register');
    await page.fill('input[name="username"]', testUsername);
    await page.fill('input[name="email"]', testInbox);
    await page.fill('input[name="password"]', 'Str0ng!Pass#99');
    await page.fill('input[name="confirmPassword"]', 'Str0ng!Pass#99');
    await page.getByRole('button', { name: 'Sign Up' }).click();

    // Wait for OTP page
    await expect(page).toHaveURL(/.*\/auth\/verify-otp/);

    // Enter wrong OTPs
    await page.fill('input[name="emailOTP"]', '000000');
    await page.getByRole('button', { name: 'Verify & Complete Registration' }).click();

    // Failed verification deletes the incomplete account and returns to signup.
    await expect(page).toHaveURL(/.*\/auth\/register/);
    const errorMessage = page.locator('section .alert-danger');
    await expect(errorMessage).toBeVisible();
    await expect(errorMessage).toContainText(/Invalid.*OTP.*account was removed/i);
  });

  test('should allow resending OTP', async ({ page }) => {
    await page.goto('/auth/register');
    await page.fill('input[name="username"]', testUsername);
    await page.fill('input[name="email"]', testInbox);
    await page.fill('input[name="password"]', 'Str0ng!Pass#99');
    await page.fill('input[name="confirmPassword"]', 'Str0ng!Pass#99');
    await page.getByRole('button', { name: 'Sign Up' }).click();

    // Wait for OTP page
    await expect(page).toHaveURL(/.*\/auth\/verify-otp/);
    await emailHelper.waitForOTP(testInbox);

    // Click resend button
    const resendButton = page.locator('button:has-text("Resend")');
    await resendButton.click();

    // Should show success message
    const successMessage = page.locator('section .alert-success');
    await expect(successMessage).toBeVisible();
    await expect(successMessage).toContainText(/code resent/i);
    await emailHelper.waitForOTP(testInbox);
  });

  test('should navigate between login and signup pages', async ({ page }) => {
    // Start at login page
    await page.goto('/auth/login');
    await expect(page.locator('h1')).toContainText('Sign In');

    // Click Sign Up link
    await page.click('a:has-text("Sign Up")');
    await expect(page).toHaveURL(/.*\/auth\/register/);
    await expect(page.locator('h1')).toContainText('Create Account');

    // Click Sign In link
    await page.click('a:has-text("Sign In")');
    await expect(page).toHaveURL(/.*\/auth\/login/);
    await expect(page.locator('h1')).toContainText('Sign In');
  });

  test('should prevent login before verification', async ({ page }) => {
    // Register user but don't verify
    await page.goto('/auth/register');
    await page.fill('input[name="username"]', testUsername);
    await page.fill('input[name="email"]', testInbox);
    await page.fill('input[name="password"]', 'Str0ng!Pass#99');
    await page.fill('input[name="confirmPassword"]', 'Str0ng!Pass#99');
    await page.getByRole('button', { name: 'Sign Up' }).click();

    // Wait for OTP page
    await expect(page).toHaveURL(/.*\/auth\/verify-otp/);

    // Try to login without verifying
    await page.goto('/auth/login');
    await page.fill('input[name="username"]', testUsername);
    await page.fill('input[name="password"]', 'Str0ng!Pass#99');
    await page.getByRole('button', { name: 'Sign In' }).click();

    // Should show error message
    const errorMessage = page.locator('section .alert-danger');
    await expect(errorMessage).toBeVisible();
    await expect(errorMessage).toContainText(/verify.*account/i);
  });
});

test.describe('Login Flow', () => {
  test('should login with existing verified user', async ({ page }) => {
    // Use the admin user that should be pre-created
    await page.goto('/auth/login');
    await page.fill('input[name="username"]', 'admin');
    await page.fill('input[name="password"]', 'password');
    await page.getByRole('button', { name: 'Sign In' }).click();

    // Should be logged in
    await expect(page).toHaveURL(/.*\/listings/, { timeout: 10000 });
    
    // Verify user is logged in
    const logoutButton = page.locator('form[action="/auth/logout"]');
    await expect(logoutButton).toBeVisible();
  });

  test('should show error for wrong password', async ({ page }) => {
    await page.goto('/auth/login');
    await page.fill('input[name="username"]', 'admin');
    await page.fill('input[name="password"]', 'wrongpassword');
    await page.click('button[type="submit"]');

    // Should show error message
    const errorMessage = page.locator('.alert-danger');
    await expect(errorMessage).toBeVisible();
    await expect(errorMessage).toContainText(/Incorrect/i);
  });

  test('should logout successfully', async ({ page }) => {
    // Login first
    await page.goto('/auth/login');
    await page.fill('input[name="username"]', 'admin');
    await page.fill('input[name="password"]', 'password');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/.*\/listings/);

    // Logout
    const logoutButton = page.locator('form[action="/auth/logout"] button');
    await logoutButton.click();

    // Should redirect to listings with success message
    await expect(page).toHaveURL(/.*\/listings/);
    const successMessage = page.locator('.alert-success');
    await expect(successMessage).toBeVisible();
    await expect(successMessage).toContainText(/Logged out/i);
  });
});
