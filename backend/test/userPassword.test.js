const User = require('../models/user');

describe('user password behavior', () => {
  const originalWorkerEnvironment = process.env.CF_WORKER;
  let saveSpy;

  beforeEach(() => {
    saveSpy = jest.spyOn(User.prototype, 'save').mockResolvedValue(undefined);
  });

  afterEach(() => {
    saveSpy.mockRestore();
    if (originalWorkerEnvironment === undefined) delete process.env.CF_WORKER;
    else process.env.CF_WORKER = originalWorkerEnvironment;
  });

  test('does not create a password hash for Cloudflare OTP accounts', async () => {
    process.env.CF_WORKER = 'true';

    const user = await User.register('otp-user', 'otp@example.test');

    expect(user.password).toBeUndefined();
    expect(saveSpy).toHaveBeenCalledTimes(1);
    await expect(user.validatePassword('any-password')).resolves.toBe(false);
  });

  test('keeps bcrypt password hashes for Node deployments', async () => {
    delete process.env.CF_WORKER;

    const user = await User.register('node-user', 'node@example.test', 'valid-password');

    expect(user.password).toMatch(/^\$2[aby]\$/);
    await expect(user.validatePassword('valid-password')).resolves.toBe(true);
    await expect(user.validatePassword('wrong-password')).resolves.toBe(false);
  });
});
