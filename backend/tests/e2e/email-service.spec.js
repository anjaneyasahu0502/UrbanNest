const { test, expect } = require('@playwright/test');
const { EmailHelper } = require('./helpers/email-helper');

test.describe('Email service integration', () => {
  let emailHelper;

  test.beforeAll(() => {
    emailHelper = new EmailHelper();
  });

  test('Mailpit is accessible for signup and password-reset email tests', async () => {
    const testEmail = emailHelper.generateTestEmail();
    try {
      expect(await emailHelper.registerInbox(testEmail)).toBe(true);
    } finally {
      await emailHelper.cleanupInbox(testEmail);
    }
  });

  test('generates unique test email addresses', () => {
    const email1 = emailHelper.generateTestEmail();
    const email2 = emailHelper.generateTestEmail();

    expect(email1).not.toBe(email2);
    expect(email1).toMatch(/@example\.test$/);
    expect(email2).toMatch(/@example\.test$/);
  });
});
