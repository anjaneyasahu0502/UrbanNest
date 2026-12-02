const request = require('supertest');

describe('Cloudflare Worker views', () => {
  const originalEnvironment = {};
  let app;

  beforeAll(() => {
    for (const name of ['CF_WORKER', 'MONGO_URL', 'SESSION_SECRET']) {
      originalEnvironment[name] = process.env[name];
    }

    process.env.CF_WORKER = 'true';
    process.env.MONGO_URL = 'mongodb://127.0.0.1:27017/urbannest';
    process.env.SESSION_SECRET = 'test-only-secret';
    require('../scripts/buildWorkerTemplates');
    app = require('../app');
  });

  afterAll(() => {
    for (const [name, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it('renders EJS content, layout, and includes without runtime template compilation', async () => {
    const response = await request(app).get('/sahayata');

    expect(response.status).toBe(200);
    expect(response.text).toContain('<title>');
    expect(response.text).toContain('Sahayata');
    expect(response.text).toContain('un-page-wrapper');
  });
});
