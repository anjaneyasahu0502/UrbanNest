const fs = require('node:fs');
const path = require('node:path');
const Listing = require('../models/listing');
const { parseHousePriceCsv, toListingDocument } = require('../utils/indiaHouseListings');

const csvPath = path.resolve(__dirname, '..', '..', 'listings', 'indian_house_prices.csv');
const csv = fs.readFileSync(csvPath, 'utf8');

describe('India house-price dataset import mapping', () => {
  test('parses all dataset rows and maps sale details without losing source fields', () => {
    const records = parseHousePriceCsv(csv);

    expect(records).toHaveLength(1000);
    expect(records[0]).toMatchObject({
      city: 'Mumbai',
      locality: 'Andheri',
      bedrooms: 3,
      bathrooms: 2,
      sqftLiving: 2128,
      propertyType: 'Independent House',
      price: 25921000,
    });

    const listing = toListingDocument(records[0], 0, 'https://images.example.test/andheri.jpg');
    expect(listing).toMatchObject({
      sourceId: 'india-house-prices-0001',
      listingType: 'sale',
      location: 'Andheri',
      city: 'Mumbai',
      country: 'India',
      price: 25921000,
      image: { url: 'https://images.example.test/andheri.jpg' },
      propertyDetails: {
        sqftLot: 3321,
        yearRenovated: 1973,
        nearbyHospitals: 4,
        society: 'Andheri Heights',
      },
    });
    expect(listing.title.length).toBeLessThanOrEqual(80);
    expect(listing.description.length).toBeGreaterThanOrEqual(20);
    expect(new Listing(listing).validateSync()).toBeUndefined();

    const mappedListings = records.map((record, index) => (
      toListingDocument(record, index, 'https://images.example.test/property.jpg')
    ));
    expect(new Set(mappedListings.map(({ sourceId }) => sourceId)).size).toBe(1000);
    expect(mappedListings.every((document) => document.price > 0 && document.listingType === 'sale')).toBe(true);
  });

  test('rejects malformed rows rather than silently dropping dataset values', () => {
    const malformedCsv = csv.replace('25921000', 'not-a-price');

    expect(() => parseHousePriceCsv(malformedCsv)).toThrow('CSV line 2: price must be a non-negative number.');
  });
});
