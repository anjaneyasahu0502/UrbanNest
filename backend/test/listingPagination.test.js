jest.mock('../models/listing', () => ({
  find: jest.fn(),
  countDocuments: jest.fn(),
}));

jest.mock('../utils/searchAssistant', () => ({
  buildMongoSearchQuery: jest.fn(),
  getSearchAssistant: jest.fn(),
}));

const express = require('express');
const request = require('supertest');
const Listing = require('../models/listing');
const listingsRouter = require('../routes/listings');

describe('listing pagination', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('loads the requested page with a bounded result set', async () => {
    const query = {
      sort: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockResolvedValue(Array.from({ length: 24 }, (_, index) => ({ _id: index }))),
    };
    Listing.find.mockReturnValue(query);
    Listing.countDocuments.mockResolvedValue(1000);

    const app = express();
    app.use((req, res, next) => {
      res.render = (_view, locals) => res.json({
        page: locals.page,
        totalPages: locals.totalPages,
        totalListings: locals.totalListings,
        rows: locals.allListings.length,
      });
      next();
    });
    app.use('/listings', listingsRouter);

    const response = await request(app).get('/listings?page=2');

    expect(Listing.find).toHaveBeenCalledWith({});
    expect(query.skip).toHaveBeenCalledWith(24);
    expect(query.limit).toHaveBeenCalledWith(24);
    expect(response.body).toEqual({
      page: 2,
      totalPages: 42,
      totalListings: 1000,
      rows: 24,
    });
  });
});
