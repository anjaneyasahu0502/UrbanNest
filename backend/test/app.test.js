const request = require('supertest');
const app = require('../app');
const mongoose = require('mongoose');

describe('Basic app health', () => {
  test('GET / returns 200', async () => {
    const res = await request(app).get('/');
    expect([200, 302]).toContain(res.statusCode);
  });

  test('GET /listings returns 200', async () => {
    const res = await request(app).get('/listings');
    expect(res.statusCode).toBe(200);
  });

  test('GET /auth/login returns 200', async () => {
    const res = await request(app).get('/auth/login');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control'] || '').not.toContain('s-maxage');
  });

  test('GET /auth/register returns 200', async () => {
    const res = await request(app).get('/auth/register');
    expect(res.statusCode).toBe(200);
  });

  test('GET /auth/admin/login returns 200', async () => {
    const res = await request(app).get('/auth/admin/login');
    expect(res.statusCode).toBe(200);
  });

  test('static assets can be cached by a shared CDN for one hour', async () => {
    const res = await request(app).get('/css/style.css');

    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=0, s-maxage=3600');
  });

  test('GET /sahayata returns 200', async () => {
    const res = await request(app).get('/sahayata');
    expect(res.statusCode).toBe(200);
  });
});

afterAll(async () => {
  await mongoose.connection.close();
});
