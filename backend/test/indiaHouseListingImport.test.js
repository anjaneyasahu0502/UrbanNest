jest.mock('../utils/pexels', () => ({
  getImageForQuery: jest.fn(),
}));

const pexels = require('../utils/pexels');
const { getLocationImages } = require('../scripts/importIndianHouseListings');

describe('India house-listing image lookup', () => {
  const originalApiKey = process.env.PEXELS_API_KEY;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.PEXELS_API_KEY = 'test-api-key';
    pexels.getImageForQuery.mockResolvedValue('https://images.example.test/locality.jpg');
  });

  afterEach(() => {
    if (originalApiKey === undefined) {
      delete process.env.PEXELS_API_KEY;
    } else {
      process.env.PEXELS_API_KEY = originalApiKey;
    }
  });

  test('fetches one Pexels image per unique locality and reuses it for its rows', async () => {
    const records = [
      { locality: 'Andheri', city: 'Mumbai', propertyType: 'Apartment' },
      { locality: 'Andheri', city: 'Mumbai', propertyType: 'Villa' },
      { locality: 'Viman Nagar', city: 'Pune', propertyType: 'Villa' },
    ];

    const images = await getLocationImages(records);

    expect(pexels.getImageForQuery).toHaveBeenCalledTimes(2);
    expect(pexels.getImageForQuery).toHaveBeenCalledWith(
      'Andheri, Mumbai, India',
      1,
      { exactQuery: true, title: 'Apartment house' }
    );
    expect(images.get('Andheri\u0000Mumbai')).toBe('https://images.example.test/locality.jpg');
  });
});
