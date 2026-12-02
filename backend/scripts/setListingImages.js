const mongoose = require('mongoose');
require('dotenv').config();
const Listing = require('../models/listing');
const pexels = require('../utils/pexels');

const MONGO_URL = require('../utils/mongoUrl');

async function main() {
  if (!process.env.PEXELS_API_KEY) {
    throw new Error('PEXELS_API_KEY must be configured in backend/.env.');
  }

  await mongoose.connect(MONGO_URL, {
    authSource: 'admin',
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
  });
  console.log('connected to DB');

  const cursor = Listing.find({}).cursor();
  const imageCache = new Map();
  let count = 0;
  let skipped = 0;
  for (let doc = await cursor.next(); doc != null; doc = await cursor.next()) {
    try {
      const locationKey = `${doc.location}\u0000${doc.city || ''}\u0000${doc.country}`;
      const query = [doc.location, doc.city, doc.country].filter(Boolean).join(', ');
      const title = doc.title || '';
      if (!imageCache.has(locationKey)) {
        imageCache.set(locationKey, await pexels.getImageForQuery(query, 1, { title }));
      }
      const imageUrl = imageCache.get(locationKey);
      if (imageUrl) {
        await Listing.updateOne({ _id: doc._id }, { $set: { 'image.url': imageUrl } });
        count += 1;
        if (count % 50 === 0) console.log(`Updated ${count} listings so far`);
      } else {
        skipped += 1;
      }
    } catch (e) {
      console.error('error for', doc._id, e.message || e);
      if (e.status) throw e;
    }
  }

  console.log(`done, updated ${count} listings; no matching image for ${skipped}`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
