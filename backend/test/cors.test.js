process.env.PORT = '8081';
process.env.NODE_ENV = 'development';
process.env.FRONTEND_ORIGIN = 'http://localhost:3000';

const request = require('supertest');
const app = require('../app');

describe('CORS policy', () => {
  test('allows the local development app origin alongside configured origins', async () => {
    const response = await request(app)
      .options('/sahayata/ask')
      .set('Origin', 'http://localhost:8081')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:8081');
  });

  test('continues to allow explicitly configured frontend origins', async () => {
    const response = await request(app)
      .options('/sahayata/ask')
      .set('Origin', 'http://localhost:3000')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:3000');
  });
});
