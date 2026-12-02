const pexels = require('../utils/pexels');

describe('Pexels image lookup', () => {
  const originalApiKey = process.env.PEXELS_API_KEY;

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalApiKey === undefined) {
      delete process.env.PEXELS_API_KEY;
    } else {
      process.env.PEXELS_API_KEY = originalApiKey;
    }
  });

  test('surfaces HTTP failures instead of treating them as empty search results', async () => {
    process.env.PEXELS_API_KEY = 'test-api-key';
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 401,
    });

    await expect(pexels.getImageForQuery('Pune, India')).rejects.toMatchObject({
      message: 'Pexels API returned HTTP 401',
      status: 401,
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('returns an image URL from a successful search', async () => {
    process.env.PEXELS_API_KEY = 'test-api-key';
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        photos: [{ src: { large: 'https://images.example.test/listing.jpg' } }],
      }),
    });

    await expect(pexels.getImageForQuery('Pune, India', 1, { exactQuery: true })).resolves.toBe(
      'https://images.example.test/listing.jpg'
    );
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(new URL(global.fetch.mock.calls[0][0]).searchParams.get('query')).toBe('Pune, India');
  });

  test('surfaces network failures when an exact query is requested', async () => {
    process.env.PEXELS_API_KEY = 'test-api-key';
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('network unavailable'));

    await expect(
      pexels.getImageForQuery('Pune, India', 1, { exactQuery: true })
    ).rejects.toThrow('Pexels network request failed: network unavailable');
  });
});
