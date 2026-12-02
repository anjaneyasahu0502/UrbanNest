jest.mock('groq-sdk', () => jest.fn());

const Groq = require('groq-sdk');
const getGroqClient = require('../utils/groqClient');

describe('Groq client configuration', () => {
  const originalGroqApiKey = process.env.GROQ_API_KEY;

  afterEach(() => {
    if (originalGroqApiKey === undefined) {
      delete process.env.GROQ_API_KEY;
    } else {
      process.env.GROQ_API_KEY = originalGroqApiKey;
    }
    jest.clearAllMocks();
  });

  test('does not create a client when no API key is configured', () => {
    delete process.env.GROQ_API_KEY;

    expect(getGroqClient()).toBeNull();
    expect(Groq).not.toHaveBeenCalled();
  });

  test('passes the configured API key to the official SDK', () => {
    const client = {};
    process.env.GROQ_API_KEY = 'test-groq-key';
    Groq.mockReturnValue(client);

    expect(getGroqClient()).toBe(client);
    expect(Groq).toHaveBeenCalledWith({ apiKey: 'test-groq-key' });
  });
});
