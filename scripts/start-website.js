const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const backendDirectory = path.resolve(__dirname, '..', 'backend');
const dotenvPath = require.resolve('dotenv', { paths: [backendDirectory] });
require(dotenvPath).config({
  path: path.join(backendDirectory, '.env'),
  quiet: true,
});

const port = Number(process.env.PORT) || 8080;
const url = `http://localhost:${port}`;
const openBrowser = require(path.join(backendDirectory, 'utils', 'openBrowser'));
const mailpitExecutable = path.resolve(__dirname, '..', 'mailpit-windows-amd64', 'mailpit.exe');
const mailpitApiUrl = new URL(process.env.MAILPIT_API_URL || 'http://127.0.0.1:8025');
const mailpitInfoUrl = new URL('/api/v1/info', mailpitApiUrl).toString();
const emailHost = (process.env.EMAIL_HOST || '127.0.0.1').toLowerCase();
const emailPort = Number(process.env.EMAIL_PORT) || 1025;
const mailpitPort = Number(mailpitApiUrl.port) || (mailpitApiUrl.protocol === 'https:' ? 443 : 80);

let mailpitProcess = null;
let backendProcess = null;
let mailpitExit = null;
let backendExit = null;
let mailpitSpawnError = null;

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const isLoopbackHost = host => ['localhost', '127.0.0.1', '::1'].includes(host);

async function checkEndpoint(endpoint, isUrbanNestPage = false) {
  try {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(2000) });
    if (!response.ok) {
      return 'occupied';
    }

    if (isUrbanNestPage) {
      const page = await response.text();
      return /UrbanNest/i.test(page) ? 'running' : 'occupied';
    }

    const info = await response.json();
    return info.Version ? 'running' : 'occupied';
  } catch {
    return 'available';
  }
}

function stopManagedProcesses(signal = 'SIGTERM') {
  for (const child of [backendProcess, mailpitProcess]) {
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill(signal);
    }
  }
}

process.once('SIGINT', () => stopManagedProcesses('SIGINT'));
process.once('SIGTERM', () => stopManagedProcesses('SIGTERM'));

async function startMailpitIfNeeded() {
  if (
    !isLoopbackHost(emailHost)
    || !isLoopbackHost(mailpitApiUrl.hostname)
    || mailpitApiUrl.protocol !== 'http:'
  ) {
    return;
  }

  const currentStatus = await checkEndpoint(mailpitInfoUrl);
  if (currentStatus === 'running') {
    console.log(`Mailpit is already running at ${mailpitApiUrl.origin}.`);
    return;
  }
  if (currentStatus === 'occupied') {
    throw new Error(`Port ${mailpitPort} is occupied by a service that is not Mailpit.`);
  }

  if (process.platform !== 'win32') {
    console.warn('Mailpit is not running. Install and start it separately on this operating system.');
    return;
  }
  if (!fs.existsSync(mailpitExecutable)) {
    throw new Error(`Bundled Mailpit executable was not found at ${mailpitExecutable}.`);
  }

  console.log('Starting bundled Mailpit...');
  mailpitProcess = spawn(mailpitExecutable, [
    '--listen', `127.0.0.1:${mailpitPort}`,
    '--smtp', `127.0.0.1:${emailPort}`,
    '--disable-version-check',
  ], {
    stdio: 'inherit',
    windowsHide: true,
  });
  mailpitProcess.on('error', error => {
    mailpitSpawnError = error;
    console.error(`Could not start Mailpit: ${error.message}`);
  });
  mailpitProcess.on('exit', (code, signal) => {
    mailpitExit = { code, signal };
  });

  const deadline = Date.now() + 15000;
  while (Date.now() < deadline && !mailpitExit && !mailpitSpawnError) {
    const status = await checkEndpoint(mailpitInfoUrl);
    if (status === 'running') {
      console.log(`Mailpit is ready at ${mailpitApiUrl.origin}.`);
      return;
    }
    if (status === 'occupied') {
      throw new Error(`Port ${mailpitPort} became occupied before Mailpit was ready.`);
    }
    await delay(250);
  }

  if (mailpitSpawnError) {
    throw new Error(`Could not start Mailpit: ${mailpitSpawnError.message}`);
  }
  if (mailpitExit) {
    throw new Error(`Mailpit exited before becoming ready (code ${mailpitExit.code || mailpitExit.signal}).`);
  }
  throw new Error('Mailpit did not become ready within 15 seconds.');
}

async function startWebsite() {
  await startMailpitIfNeeded();

  const existingServer = await checkEndpoint(url, true);
  if (existingServer === 'running') {
    if (process.env.NODE_ENV === 'test') {
      throw new Error('Stop the existing UrbanNest server before running E2E tests.');
    }
    console.log(`UrbanNest is already running at ${url}. Opening it in your browser.`);
    openBrowser(url);
    return;
  }
  if (existingServer === 'occupied') {
    throw new Error(`Port ${port} is already serving another website. Change PORT in backend/.env and try again.`);
  }

  backendProcess = spawn(process.execPath, ['app.js'], {
    cwd: backendDirectory,
    env: { ...process.env, OPEN_BROWSER: 'false' },
    stdio: 'inherit',
  });
  backendProcess.on('error', error => {
    console.error(`Could not start the UrbanNest backend: ${error.message}`);
  });
  backendProcess.on('exit', (code, signal) => {
    backendExit = { code, signal };
    process.exitCode = signal ? 1 : (code || 0);
    if (mailpitProcess && mailpitProcess.exitCode === null) {
      mailpitProcess.kill(signal || 'SIGTERM');
    }
  });

  const deadline = Date.now() + 120000;
  while (Date.now() < deadline && !backendExit) {
    const status = await checkEndpoint(url, true);
    if (status === 'running') {
      console.log(`UrbanNest is running at ${url}. Opening it in your browser.`);
      openBrowser(url);
      return;
    }
    if (status === 'occupied') {
      throw new Error(`Port ${port} is serving another website. Stop it or change PORT in backend/.env.`);
    }
    await delay(500);
  }

  if (!backendExit) {
    throw new Error(`UrbanNest did not become available at ${url} within 120 seconds.`);
  }
  throw new Error(`UrbanNest backend exited before becoming ready (code ${backendExit.code || backendExit.signal}).`);
}

startWebsite().catch(error => {
  console.error(`Could not start UrbanNest: ${error.message}`);
  stopManagedProcesses();
  process.exitCode = 1;
});
