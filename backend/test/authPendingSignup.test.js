jest.mock('../models/user', () => ({
  findOne: jest.fn(),
  findById: jest.fn(),
  register: jest.fn(),
  deleteOne: jest.fn(),
}));

jest.mock('../utils/otpService', () => ({
  sendEmailOTP: jest.fn(),
}));

const express = require('express');
const request = require('supertest');
const User = require('../models/user');
const { sendEmailOTP } = require('../utils/otpService');
const authRouter = require('../routes/auth');

function createApp(session, flashes) {
  const app = express();
  app.use(express.urlencoded({ extended: true }));
  app.use((req, res, next) => {
    req.session = session;
    req.flash = (type, message) => flashes.push({ type, message });
    req.login = (user, callback) => {
      req.user = user;
      callback(null);
    };
    next();
  });
  app.use('/auth', authRouter);
  return app;
}

function createPendingUser() {
  return {
    _id: 'pending-user-id',
    email: 'new-user@example.test',
    emailVerified: false,
    phoneVerified: false,
    generateOTP: jest.fn(() => '123456'),
    setOTP: jest.fn().mockResolvedValue(undefined),
    verifyOTP: jest.fn(),
    save: jest.fn().mockResolvedValue(undefined),
    markVerified: jest.fn().mockResolvedValue(undefined),
  };
}

describe('email-verified signup', () => {
  const originalWorkerEnvironment = process.env.CF_WORKER;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    if (originalWorkerEnvironment === undefined) delete process.env.CF_WORKER;
    else process.env.CF_WORKER = originalWorkerEnvironment;
  });

  test('removes the incomplete account when initial email delivery fails', async () => {
    const user = createPendingUser();
    const session = {};
    const flashes = [];
    User.findOne.mockResolvedValue(null);
    User.register.mockResolvedValue(user);
    User.deleteOne.mockResolvedValue({ deletedCount: 1 });
    sendEmailOTP.mockRejectedValue(new Error('SendGrid request failed'));

    const response = await request(createApp(session, flashes))
      .post('/auth/register')
      .type('form')
      .send({
        username: 'anshu0502',
        email: 'new-user@example.test',
        password: 'valid-password',
        confirmPassword: 'valid-password',
      });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/auth/register');
    expect(User.deleteOne).toHaveBeenCalledWith({
      _id: user._id,
      emailVerified: { $ne: true },
      phoneVerified: { $ne: true },
    });
    expect(session.pendingUserId).toBeUndefined();
  });

  test('registers without a phone number and emails the verification OTP', async () => {
    const user = createPendingUser();
    const session = {};
    const flashes = [];
    User.findOne.mockResolvedValue(null);
    User.register.mockResolvedValue(user);
    sendEmailOTP.mockResolvedValue({ success: true });

    const response = await request(createApp(session, flashes))
      .post('/auth/register')
      .type('form')
      .send({
        username: 'anshu0502',
        email: 'new-user@example.test',
        password: 'valid-password',
        confirmPassword: 'valid-password',
      });

    expect(response.headers.location).toBe('/auth/verify-otp');
    expect(User.register).toHaveBeenCalledWith(
      'anshu0502',
      'new-user@example.test',
      'valid-password'
    );
    expect(user.setOTP).toHaveBeenCalledWith('123456');
    expect(sendEmailOTP).toHaveBeenCalledWith(user.email, '123456');
    expect(session.pendingUserId).toBe(user._id);
  });

  test('normalizes username and email before checking and creating an account', async () => {
    const user = createPendingUser();
    User.findOne.mockResolvedValue(null);
    User.register.mockResolvedValue(user);
    sendEmailOTP.mockResolvedValue({ success: true });

    await request(createApp({}, []))
      .post('/auth/register')
      .type('form')
      .send({
        username: '  Anshu0502 ',
        email: ' New-User@Example.Test ',
        password: 'valid-password',
        confirmPassword: 'valid-password',
      });

    expect(User.findOne).toHaveBeenCalledWith({
      $or: [
        { username: /^anshu0502$/i },
        { email: /^new-user@example\.test$/i },
      ],
    });
    expect(User.register).toHaveBeenCalledWith(
      'anshu0502',
      'new-user@example.test',
      'valid-password'
    );
    expect(sendEmailOTP).toHaveBeenCalledWith(user.email, '123456');
  });

  test.each([
    ['Invalid OTP', { success: false, message: 'Invalid OTP' }],
    ['OTP expired', { success: false, message: 'OTP expired' }],
  ])('deletes the pending account after an %s verification failure', async (message, result) => {
    const user = createPendingUser();
    user.verifyOTP.mockReturnValue(result);
    const session = { pendingUserId: user._id };
    const flashes = [];
    User.findById.mockResolvedValue(user);
    User.deleteOne.mockResolvedValue({ deletedCount: 1 });

    const response = await request(createApp(session, flashes))
      .post('/auth/verify-otp')
      .type('form')
      .send({ emailOTP: '000000' });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/auth/register');
    expect(User.deleteOne).toHaveBeenCalledWith({
      _id: user._id,
      emailVerified: { $ne: true },
      phoneVerified: { $ne: true },
    });
    expect(session.pendingUserId).toBeUndefined();
    expect(flashes[0].message).toContain('Your incomplete account was removed');
    expect(user.verifyOTP).toHaveBeenCalledWith('000000');
  });

  test('marks the email verified after a valid email OTP', async () => {
    const user = createPendingUser();
    user.verifyOTP.mockReturnValue({ success: true });
    const session = { pendingUserId: user._id };
    User.findById.mockResolvedValue(user);

    const response = await request(createApp(session, []))
      .post('/auth/verify-otp')
      .type('form')
      .send({ emailOTP: '123456' });

    expect(response.headers.location).toBe('/auth/login');
    expect(user.markVerified).toHaveBeenCalledTimes(1);
    expect(session.pendingUserId).toBeUndefined();
  });

  test('uses emailed OTPs for password reset too', async () => {
    const user = {
      ...createPendingUser(),
      emailVerified: true,
    };
    const session = {};
    const flashes = [];
    User.findOne.mockResolvedValue(user);
    User.findById.mockResolvedValue(user);
    sendEmailOTP.mockResolvedValue({ success: true });
    user.verifyOTP.mockReturnValue({ success: true });
    const app = createApp(session, flashes);

    const startResponse = await request(app)
      .post('/auth/forgot-password')
      .type('form')
      .send({ email: user.email });

    expect(startResponse.headers.location).toBe('/auth/reset-verify-otp');
    expect(user.setOTP).toHaveBeenCalledWith('123456');
    expect(sendEmailOTP).toHaveBeenCalledWith(user.email, '123456');
    expect(session.resetUserId).toBe(user._id);

    const verifyResponse = await request(app)
      .post('/auth/reset-verify-otp')
      .type('form')
      .send({ emailOTP: '123456' });

    expect(verifyResponse.headers.location).toBe('/auth/reset-password');
    expect(user.verifyOTP).toHaveBeenCalledWith('123456');
    expect(session.resetVerified).toBe(true);
  });

  test('allows Cloudflare sign-up without a password', async () => {
    process.env.CF_WORKER = 'true';
    const user = createPendingUser();
    User.findOne.mockResolvedValue(null);
    User.register.mockResolvedValue(user);
    sendEmailOTP.mockResolvedValue({ success: true });

    const response = await request(createApp({}, []))
      .post('/auth/register')
      .type('form')
      .send({ username: 'otp-user', email: user.email });

    expect(response.headers.location).toBe('/auth/verify-otp');
    expect(User.register).toHaveBeenCalledWith('otp-user', user.email, undefined);
    expect(sendEmailOTP).toHaveBeenCalledWith(user.email, '123456');
  });

  test('sends and accepts a sign-in OTP on Cloudflare', async () => {
    process.env.CF_WORKER = 'true';
    const user = {
      ...createPendingUser(),
      emailVerified: true,
      username: 'otp-user',
      role: 'user',
    };
    const session = {};
    const flashes = [];
    user.verifyOTP.mockReturnValue({ success: true });
    User.findOne.mockResolvedValue(user);
    User.findById.mockResolvedValue(user);
    sendEmailOTP.mockResolvedValue({ success: true });
    const app = createApp(session, flashes);

    const sendResponse = await request(app)
      .post('/auth/login')
      .type('form')
      .send({ username: user.username });

    expect(sendResponse.headers.location).toBe('/auth/login-verify-otp');
    expect(session.pendingLoginUserId).toBe(user._id);
    expect(session.pendingLoginAdmin).toBe(false);
    expect(user.setOTP).toHaveBeenCalledWith('123456');
    expect(sendEmailOTP).toHaveBeenCalledWith(user.email, '123456');

    const verifyResponse = await request(app)
      .post('/auth/login-verify-otp')
      .type('form')
      .send({ emailOTP: '123456' });

    expect(verifyResponse.headers.location).toBe('/listings');
    expect(user.verifyOTP).toHaveBeenCalledWith('123456');
    expect(user.emailOTP).toBeUndefined();
    expect(session.pendingLoginUserId).toBeUndefined();
  });

  test('does not send an admin sign-in code to a non-admin account', async () => {
    process.env.CF_WORKER = 'true';
    const user = {
      ...createPendingUser(),
      emailVerified: true,
      role: 'user',
    };
    User.findOne.mockResolvedValue(user);

    const response = await request(createApp({}, []))
      .post('/auth/admin/login')
      .type('form')
      .send({ username: user.email });

    expect(response.headers.location).toBe('/auth/admin/login');
    expect(sendEmailOTP).not.toHaveBeenCalled();
  });

  test('does not expose password reset routes on Cloudflare', async () => {
    process.env.CF_WORKER = 'true';

    const response = await request(createApp({}, []))
      .get('/auth/forgot-password');

    expect(response.headers.location).toBe('/auth/login');
  });
});
