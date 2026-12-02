const path = require('node:path');

const dotenvConfig = process.env.CF_WORKER === 'true'
  ? {}
  : require('dotenv').config({
    path: path.resolve(__dirname, '..', '.env'),
    quiet: true,
  });

const mongoUrl = dotenvConfig.parsed && dotenvConfig.parsed.MONGO_URL
  ? dotenvConfig.parsed.MONGO_URL
  : process.env.MONGO_URL;
if (!mongoUrl) {
  throw new Error('MONGO_URL must be configured in the environment.');
}

module.exports = mongoUrl;
