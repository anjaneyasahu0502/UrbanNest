const mongoose = require('mongoose');
require('dotenv').config();
const User = require('../models/user');
const bcrypt = require('bcrypt');

const MONGO_URL = require('../utils/mongoUrl');

const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

async function main() {
  if (![ADMIN_EMAIL, ADMIN_USERNAME, ADMIN_PASSWORD].every(Boolean)) {
    throw new Error('ADMIN_EMAIL, ADMIN_USERNAME, and ADMIN_PASSWORD must be set.');
  }

  await mongoose.connect(MONGO_URL, {
    authSource: 'admin',
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
  });
  console.log('Connected to DB');

  try {
    // Find by email OR username
    let admin = await User.findOne({
      $or: [{ email: ADMIN_EMAIL }, { username: ADMIN_USERNAME }]
    });

    if (!admin) {
      // Create fresh admin
      const hash = await bcrypt.hash(ADMIN_PASSWORD, 12);
      admin = new User({
        username:      ADMIN_USERNAME,
        email:         ADMIN_EMAIL,
        password:      hash,
        role:          'admin',
        emailVerified: true,
      });
      await admin.save();
      console.log(`✅ Created admin account`);
      console.log(`   username : ${ADMIN_USERNAME}`);
      console.log(`   email    : ${ADMIN_EMAIL}`);
    } else {
      // Ensure critical fields are correct
      admin.role          = 'admin';
      admin.emailVerified = true;
      admin.email         = ADMIN_EMAIL;
      admin.username      = ADMIN_USERNAME;
      // Reset password to known value
      admin.password = await bcrypt.hash(ADMIN_PASSWORD, 12);
      await admin.save();
      console.log(`✅ Admin account updated`);
      console.log(`   username : ${ADMIN_USERNAME}`);
      console.log(`   email    : ${ADMIN_EMAIL}`);
    }
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from DB');
  }
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
