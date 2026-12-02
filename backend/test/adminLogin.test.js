jest.mock('../models/user', () => ({
  findOne: jest.fn(),
}));

jest.mock('../utils/otpService', () => ({
  sendEmailOTP: jest.fn(),
}));

const express = require('express');
const request = require('supertest');
const User = require('../models/user');
const authRouter = require('../routes/auth');

function createApp() {
  const app = express();
  app.use(express.urlencoded({ extended: true }));
  app.use((req, res, next) => {
    req.flash = jest.fn();
    req.login = (user, callback) => {
      req.user = user;
      callback(null);
    };
    next();
  });
  app.use('/auth', authRouter);
  return app;
}

describe('admin login', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('allows an admin to sign in with their email address', async () => {
    const admin = {
      username: 'admin-user',
      email: 'admin@example.test',
      role: 'admin',
      validatePassword: jest.fn().mockResolvedValue(true),
    };
    User.findOne.mockResolvedValue(admin);

    const response = await request(createApp())
      .post('/auth/admin/login')
      .type('form')
      .send({ username: ' ADMIN@example.test ', password: 'valid-password' });

    expect(User.findOne).toHaveBeenCalledWith({
      $or: [
        { username: /^admin@example\.test$/i },
        { email: /^admin@example\.test$/i },
      ],
    });
    expect(admin.validatePassword).toHaveBeenCalledWith('valid-password');
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/listings');
  });

  test('does not log in an admin with an invalid password', async () => {
    const admin = {
      username: 'admin-user',
      role: 'admin',
      validatePassword: jest.fn().mockResolvedValue(false),
    };
    User.findOne.mockResolvedValue(admin);

    const response = await request(createApp())
      .post('/auth/admin/login')
      .type('form')
      .send({ username: 'admin-user', password: 'wrong-password' });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/auth/admin/login');
    expect(admin.validatePassword).toHaveBeenCalledWith('wrong-password');
  });
});
