jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
}));

jest.mock('@sendgrid/mail', () => ({
  setApiKey: jest.fn(),
  send: jest.fn(),
}));

describe('OTP email providers', () => {
  const originalEnvironment = {
    EMAIL_HOST: process.env.EMAIL_HOST,
    EMAIL_PORT: process.env.EMAIL_PORT,
    SENDGRID_API_KEY: process.env.SENDGRID_API_KEY,
    SENDGRID_FROM_EMAIL: process.env.SENDGRID_FROM_EMAIL,
    SENDGRID_FROM_NAME: process.env.SENDGRID_FROM_NAME,
  };
  let nodemailer;
  let sgMail;

  beforeEach(() => {
    jest.resetModules();
    process.env.EMAIL_HOST = '127.0.0.1';
    process.env.EMAIL_PORT = '1025';
    delete process.env.SENDGRID_API_KEY;
    delete process.env.SENDGRID_FROM_EMAIL;
    delete process.env.SENDGRID_FROM_NAME;
    nodemailer = require('nodemailer');
    sgMail = require('@sendgrid/mail');
  });

  afterEach(() => {
    for (const [key, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    jest.restoreAllMocks();
  });

  test('sends the OTP through local Mailpit', async () => {
    const sendMail = jest.fn().mockResolvedValue({});
    nodemailer.createTransport.mockReturnValue({ sendMail });
    const { sendEmailOTP } = require('../utils/otpService');

    await expect(sendEmailOTP('test@example.test', '123456'))
      .resolves.toMatchObject({ success: true });

    expect(nodemailer.createTransport).toHaveBeenCalledWith({
      host: '127.0.0.1',
      port: 1025,
      secure: false,
    });
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({
      from: '"UrbanNest" <urbannest@localhost.test>',
      to: 'test@example.test',
      subject: 'Email Verification OTP - UrbanNest',
      text: expect.stringContaining('123456'),
      html: expect.stringContaining('123456'),
    }));
    expect(sgMail.send).not.toHaveBeenCalled();
  });

  test('sends OTP through SendGrid with the configured verified sender', async () => {
    process.env.SENDGRID_API_KEY = 'test-sendgrid-key';
    process.env.SENDGRID_FROM_EMAIL = 'verified@example.test';
    process.env.SENDGRID_FROM_NAME = 'UrbanNest Test';
    sgMail.send.mockResolvedValue([{ statusCode: 202 }]);
    const { sendEmailOTP } = require('../utils/otpService');

    await expect(sendEmailOTP('test@example.test', '123456'))
      .resolves.toMatchObject({ success: true });

    expect(sgMail.setApiKey).toHaveBeenCalledWith('test-sendgrid-key');
    expect(sgMail.send).toHaveBeenCalledWith(expect.objectContaining({
      to: 'test@example.test',
      from: { email: 'verified@example.test', name: 'UrbanNest Test' },
      subject: 'Email Verification OTP - UrbanNest',
      text: expect.stringContaining('123456'),
      html: expect.stringContaining('123456'),
    }));
    expect(nodemailer.createTransport).not.toHaveBeenCalled();
  });

  test('requires a verified sender address when SendGrid is configured', async () => {
    process.env.SENDGRID_API_KEY = 'test-sendgrid-key';
    const { sendEmailOTP } = require('../utils/otpService');
    jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(sendEmailOTP('test@example.test', '123456'))
      .rejects.toThrow('Set SENDGRID_FROM_EMAIL to a verified sender address');
    expect(sgMail.send).not.toHaveBeenCalled();
  });

  test('rejects invalid codes and propagates SendGrid delivery errors', async () => {
    process.env.SENDGRID_API_KEY = 'test-sendgrid-key';
    process.env.SENDGRID_FROM_EMAIL = 'verified@example.test';
    const { sendEmailOTP } = require('../utils/otpService');
    jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(sendEmailOTP('test@example.test', '12ab56'))
      .rejects.toThrow('exactly six digits');
    expect(sgMail.send).not.toHaveBeenCalled();

    sgMail.send.mockRejectedValue(new Error('SendGrid rejected the message'));
    await expect(sendEmailOTP('test@example.test', '123456'))
      .rejects.toThrow('SendGrid rejected the message');
  });
});
