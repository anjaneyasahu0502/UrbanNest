jest.mock('../utils/groqClient', () => jest.fn());

const getGroqClient = require('../utils/groqClient');
const request = require('supertest');
const app = require('../app');

describe('Sahayata chatbot API', () => {
  const originalGroqApiKey = process.env.GROQ_API_KEY;
  const originalGroqModel = process.env.GROQ_MODEL;
  let createCompletion;

  beforeEach(() => {
    process.env.GROQ_API_KEY = 'test-groq-key';
    process.env.GROQ_MODEL = 'openai/gpt-oss-120b';
    createCompletion = jest.fn();
    getGroqClient.mockReturnValue({
      chat: {
        completions: {
          create: createCompletion,
        },
      },
    });
  });

  afterEach(() => {
    if (originalGroqApiKey === undefined) {
      delete process.env.GROQ_API_KEY;
    } else {
      process.env.GROQ_API_KEY = originalGroqApiKey;
    }
    if (originalGroqModel === undefined) {
      delete process.env.GROQ_MODEL;
    } else {
      process.env.GROQ_MODEL = originalGroqModel;
    }
    jest.restoreAllMocks();
  });

  test('returns a successful Groq response as JSON', async () => {
    createCompletion.mockResolvedValue({
      choices: [{ message: { content: 'Namaste! Welcome to Bengaluru.' } }],
    });

    const response = await request(app)
      .post('/sahayata/ask')
      .send({ message: 'Tell me about Bengaluru' });

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toEqual({
      response: 'Namaste! Welcome to Bengaluru.',
      error: false,
    });
    expect(createCompletion).toHaveBeenCalledWith(expect.objectContaining({
      model: 'openai/gpt-oss-120b',
      messages: expect.arrayContaining([
        expect.objectContaining({
          role: 'user',
          content: 'Tell me about Bengaluru',
        }),
      ]),
    }));
  });

  test('returns JSON if Groq responds with non-JSON content', async () => {
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});
    createCompletion.mockRejectedValue(new SyntaxError('Unexpected token <'));

    const response = await request(app)
      .post('/sahayata/ask')
      .send({ message: 'Suggest places in Delhi' });

    expect(response.status).toBe(502);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body.error).toBe(true);
    expect(response.body.response).toContain('unexpected response');
    expect(logError).toHaveBeenCalled();
  });

  test('returns an authentication message for a Groq SDK 401 error', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    createCompletion.mockRejectedValue(Object.assign(new Error('Invalid API Key'), { status: 401 }));

    const response = await request(app)
      .post('/sahayata/ask')
      .send({ message: 'Tell me about Bengaluru' });

    expect(response.status).toBe(200);
    expect(response.body.response).toContain('Authentication failed');
    expect(response.body.error).toBe(true);
  });

  test('returns JSON for malformed client JSON instead of an HTML error page', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const response = await request(app)
      .post('/sahayata/ask')
      .set('Content-Type', 'application/json')
      .send('{');

    expect(response.status).toBe(400);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body.error).toBe(true);
    expect(createCompletion).not.toHaveBeenCalled();
  });

  test('returns JSON for unknown Sahayata endpoints', async () => {
    const response = await request(app).post('/sahayata/unknown');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body.error).toBe(true);
  });
});
