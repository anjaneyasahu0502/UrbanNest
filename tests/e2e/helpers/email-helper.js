const crypto = require('node:crypto');

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

class EmailHelper {
  constructor() {
    this.apiUrl = (process.env.MAILPIT_API_URL || 'http://127.0.0.1:8025').replace(/\/+$/, '');
    this.inboxes = new Set();
    this.seenMessageIds = new Map();
  }

  generateTestEmail() {
    return `pw-test-${crypto.randomUUID()}@example.test`;
  }

  async request(path, options = {}) {
    const url = `${this.apiUrl}${path}`;
    let response;
    try {
      response = await fetch(url, {
        ...options,
        headers: {
          Accept: 'application/json',
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
          ...options.headers,
        },
        signal: AbortSignal.timeout(5000),
      });
    } catch (error) {
      throw new Error(`Mailpit API at ${this.apiUrl} is unavailable: ${error.message}`, { cause: error });
    }

    if (!response.ok) {
      const details = await response.text();
      throw new Error(`Mailpit API request failed (${response.status}): ${details}`);
    }

    return options.method === 'DELETE' ? null : response.json();
  }

  async registerInbox(email) {
    const deadline = Date.now() + 10000;
    while (true) {
      try {
        await this.request('/api/v1/info');
        break;
      } catch (error) {
        if (!error.cause || Date.now() >= deadline) {
          throw error;
        }
        await delay(250);
      }
    }

    this.inboxes.add(email);
    this.seenMessageIds.set(email, new Set());
    return true;
  }

  async getEmails(email) {
    this.assertRegistered(email);
    const query = encodeURIComponent(`to:${email}`);
    const { messages = [] } = await this.request(`/api/v1/search?query=${query}&limit=50`);
    return Promise.all(messages.map(message => this.getMessage(message.ID)));
  }

  async getMessage(messageId) {
    const message = await this.request(`/api/v1/message/${encodeURIComponent(messageId)}`);
    return {
      ...message,
      id: message.ID,
      subject: message.Subject || '',
      from: message.From?.Address || '',
      to: (message.To || []).map(address => address.Address),
      html: message.HTML || '',
      body: [message.Text, message.HTML].filter(Boolean).join('\n'),
    };
  }

  async waitForOTP(email, options = {}) {
    const {
      timeoutMs = 30000,
      subject = 'Email Verification OTP',
    } = options;
    this.assertRegistered(email);

    const seen = this.seenMessageIds.get(email);
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      const emails = await this.getEmails(email);
      for (const message of emails) {
        if (seen.has(message.id) || !message.subject.includes(subject)) {
          continue;
        }

        seen.add(message.id);
        const otp = this.extractOTPFromContent(message.body);
        if (otp) {
          return otp;
        }
      }
      await delay(1000);
    }

    throw new Error(`Timed out after ${timeoutMs}ms waiting for an OTP email sent to ${email}.`);
  }

  async cleanupInbox(email) {
    if (!this.inboxes.has(email)) {
      return;
    }

    const query = encodeURIComponent(`to:${email}`);
    await this.request(`/api/v1/search?query=${query}`, { method: 'DELETE' });
    this.inboxes.delete(email);
    this.seenMessageIds.delete(email);
  }

  extractOTPFromContent(content) {
    const match = String(content || '').match(/\b\d{6}\b/);
    return match ? match[0] : null;
  }

  async waitForEmail(email, subject, timeoutMs = 30000) {
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      const emails = await this.getEmails(email);
      const matchingEmail = emails.find(message =>
        message.subject.toLowerCase().includes(subject.toLowerCase())
      );

      if (matchingEmail) {
        return matchingEmail;
      }
      await delay(1000);
    }

    return null;
  }

  assertRegistered(email) {
    if (!this.inboxes.has(email)) {
      throw new Error(`No Mailpit test inbox has been registered for ${email}.`);
    }
  }
}

module.exports = { EmailHelper };
