const mongoose = require('mongoose');
const User = require('../models/user');
require('dotenv').config();

const MONGO_URL = require('../backend/utils/mongoUrl');

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminUsername = process.env.ADMIN_USERNAME;
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (![adminEmail, adminUsername, adminPassword].every(Boolean)) {
    throw new Error('ADMIN_EMAIL, ADMIN_USERNAME, and ADMIN_PASSWORD must be set.');
  }

  await mongoose.connect(MONGO_URL);
  try {
    let admin = await User.findOne({ email: adminEmail });
    
    if (!admin) {
      console.log(`Creating new admin: ${adminEmail}...`);
      admin = await User.register(adminUsername, adminEmail, adminPassword);
    } else {
      console.log(`Updating existing user to admin: ${adminEmail}...`);
      const bcrypt = require('bcrypt');
      admin.password = await bcrypt.hash(adminPassword, 12);
      admin.username = adminUsername;
    }

    admin.role = 'admin';
    admin.emailVerified = true;
    await admin.save();
    
    console.log('-----------------------------------');
    console.log('ADMIN SETUP SUCCESSFUL');
    console.log(`Username: ${adminUsername}`);
    console.log(`Email:    ${adminEmail}`);    console.log('Role:     admin');
    console.log('-----------------------------------');
  } catch (error) {
    console.error('Error setting up admin:', error);
  } finally {
    mongoose.disconnect();
  }
}

main().catch(console.error);
