const getGstRate = require('../utils/getGstRate');

describe('GST rate by nightly tariff', () => {
  test.each([
    { price: 999, expectedRate: 0.05 },
    { price: 1000, expectedRate: 0.12 },
    { price: 6999, expectedRate: 0.12 },
    { price: 7000, expectedRate: 0.28 },
  ])('uses GST rate $expectedRate for nightly tariff ₹$price', ({ price, expectedRate }) => {
    expect(getGstRate(price)).toBe(expectedRate);
  });
});
