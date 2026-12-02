require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/user');
const Booking = require('../models/booking');
const Review = require('../models/review');
const Listing = require('../models/listing');

const MONGO_URL = require('../utils/mongoUrl');

async function main() {
  await mongoose.connect(MONGO_URL, {
    authSource: 'admin',
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
  });

  try {
    const users = await User.find({ role: { $ne: 'admin' } }).select('_id').lean();
    const userIds = users.map((user) => user._id);
    if (!userIds.length) {
      console.log('No non-admin accounts found; admin accounts were preserved.');
      return;
    }

    const bookings = await Booking.deleteMany({ user: { $in: userIds } });
    const reviews = await Review.deleteMany({ author: { $in: userIds } });
    const listings = await Listing.updateMany(
      { author: { $in: userIds } },
      { $unset: { author: 1 } }
    );
    const result = await User.deleteMany({
      _id: { $in: userIds },
      role: { $ne: 'admin' },
    });

    console.log(
      `Deleted ${result.deletedCount} non-admin account(s), ${bookings.deletedCount} booking(s), and ${reviews.deletedCount} review(s); detached ${listings.modifiedCount} listing author reference(s).`
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error('Failed to delete users:', err.message);
  process.exit(1);
});
