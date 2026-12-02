function getGstRate(pricePerNight) {
  if (pricePerNight >= 7000) return 0.28;
  if (pricePerNight >= 1000) return 0.12;
  return 0.05;
}

module.exports = getGstRate;
