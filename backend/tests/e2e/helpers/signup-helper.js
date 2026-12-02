const { MongoClient } = require('mongodb');

class SignupHelper {
  constructor() {
    const mongoUrl = process.env.MONGO_URL;
    if (!mongoUrl) {
      throw new Error('MONGO_URL must be configured to clean up signup E2E users.');
    }

    this.client = new MongoClient(mongoUrl);
  }

  async connect() {
    await this.client.connect();
  }

  async cleanupTestUser(email) {
    await this.client.db().collection('users').deleteOne({
      email,
      username: /^testuser/,
    });
  }

  async close() {
    await this.client.close();
  }
}

module.exports = { SignupHelper };
