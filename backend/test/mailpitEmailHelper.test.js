const { EmailHelper } = require('../tests/e2e/helpers/email-helper');

describe('Mailpit E2E email helper', () => {
  const originalApiUrl = process.env.MAILPIT_API_URL;
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env.MAILPIT_API_URL = 'http://mailpit.test';
    global.fetch = jest.fn();
  });

  afterEach(() => {
    if (originalApiUrl === undefined) {
      delete process.env.MAILPIT_API_URL;
    } else {
      process.env.MAILPIT_API_URL = originalApiUrl;
    }
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  test('finds fresh OTPs and removes only messages for its test address', async () => {
    let searchCount = 0;
    global.fetch.mockImplementation(async (url, options = {}) => {
      if (url.endsWith('/api/v1/info')) {
        return { ok: true, status: 200, json: async () => ({ Version: 'test' }) };
      }

      if (url.includes('/api/v1/search?query=')) {
        if (options.method === 'DELETE') {
          return { ok: true, status: 200, text: async () => 'OK' };
        }

        searchCount += 1;
        const messages = searchCount === 1
          ? [{ ID: 'message-1', Subject: 'Email Verification OTP - UrbanNest' }]
          : [
              { ID: 'message-2', Subject: 'Email Verification OTP - UrbanNest' },
              { ID: 'message-1', Subject: 'Email Verification OTP - UrbanNest' },
            ];
        return { ok: true, status: 200, json: async () => ({ messages }) };
      }

      if (url.endsWith('/message/message-1') || url.endsWith('/message/message-2')) {
        const id = url.endsWith('/message/message-1') ? 'message-1' : 'message-2';
        const otp = id === 'message-1' ? '123456' : '654321';
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ID: id,
            Subject: 'Email Verification OTP - UrbanNest',
            From: { Address: 'urbannest@localhost' },
            To: [{ Address: 'pw-test@example.test' }],
            Text: `Your verification code is ${otp}.`,
            HTML: `<p>${otp}</p>`,
          }),
        };
      }

      throw new Error(`Unexpected Mailpit request: ${url}`);
    });

    const helper = new EmailHelper();
    const email = helper.generateTestEmail();
    await helper.registerInbox(email);

    expect(email).toMatch(/^pw-test-[\da-f-]+@example\.test$/);
    await expect(helper.waitForOTP(email)).resolves.toBe('123456');
    await expect(helper.waitForOTP(email)).resolves.toBe('654321');
    await helper.cleanupInbox(email);

    expect(global.fetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/api/v1/search?query='),
      expect.objectContaining({ method: 'DELETE' })
    );
  });

  test('surfaces Mailpit API errors rather than returning a fake OTP', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => 'Mailpit unavailable',
    });

    const helper = new EmailHelper();
    await expect(helper.registerInbox(helper.generateTestEmail()))
      .rejects.toThrow('Mailpit API request failed (500): Mailpit unavailable');
  });
});
