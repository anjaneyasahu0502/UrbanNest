jest.mock('node:child_process', () => ({
  spawn: jest.fn(),
}));

const { EventEmitter } = require('node:events');
const { spawn } = require('node:child_process');
const openBrowser = require('../utils/openBrowser');

describe('openBrowser', () => {
  const originalEnvironment = {
    NODE_ENV: process.env.NODE_ENV,
    CI: process.env.CI,
    OPEN_BROWSER: process.env.OPEN_BROWSER,
  };
  let browserProcess;

  beforeEach(() => {
    browserProcess = Object.assign(new EventEmitter(), { unref: jest.fn() });
    spawn.mockReturnValue(browserProcess);
    process.env.NODE_ENV = 'development';
    delete process.env.CI;
    delete process.env.OPEN_BROWSER;
  });

  afterEach(() => {
    for (const [key, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    jest.clearAllMocks();
  });

  test('opens the configured URL using the operating system browser', () => {
    openBrowser('http://localhost:8081');

    const expectedCommand = process.platform === 'win32'
      ? 'rundll32.exe'
      : process.platform === 'darwin' ? 'open' : 'xdg-open';
    expect(spawn).toHaveBeenCalledWith(
      expectedCommand,
      expect.arrayContaining(['http://localhost:8081']),
      expect.objectContaining({ detached: true, stdio: 'ignore' })
    );
    expect(browserProcess.unref).toHaveBeenCalled();
  });

  test('does not open a browser in production', () => {
    process.env.NODE_ENV = 'production';
    openBrowser('http://localhost:8081');
    expect(spawn).not.toHaveBeenCalled();
  });

  test('does not open a browser in CI', () => {
    process.env.CI = 'true';
    openBrowser('http://localhost:8081');
    expect(spawn).not.toHaveBeenCalled();
  });

  test('respects an explicit opt-out', () => {
    process.env.OPEN_BROWSER = 'false';
    openBrowser('http://localhost:8081');
    expect(spawn).not.toHaveBeenCalled();
  });
});
