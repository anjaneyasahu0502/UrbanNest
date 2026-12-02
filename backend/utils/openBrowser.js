const { spawn } = require('node:child_process');

function openBrowser(url) {
  if (
    process.env.NODE_ENV === 'production'
    || process.env.CI === 'true'
    || process.env.OPEN_BROWSER === 'false'
  ) {
    return;
  }

  let command;
  let args;
  if (process.platform === 'win32') {
    command = 'rundll32.exe';
    args = ['url.dll,FileProtocolHandler', url];
  } else if (process.platform === 'darwin') {
    command = 'open';
    args = [url];
  } else {
    command = 'xdg-open';
    args = [url];
  }

  const browserProcess = spawn(command, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  browserProcess.on('error', (error) => {
    console.warn(`Could not open browser at ${url}: ${error.message}`);
  });
  browserProcess.unref();
}

module.exports = openBrowser;
