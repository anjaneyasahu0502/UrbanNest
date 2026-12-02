#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🚀 Setting up E2E Testing Environment\n');

// Check if .env exists
const envPath = path.join(__dirname, '..', '.env');
if (!fs.existsSync(envPath)) {
  console.log('⚠️  .env file not found. Creating from .env.example...');
  const envExamplePath = path.join(__dirname, '..', '.env.example');
  if (fs.existsSync(envExamplePath)) {
    fs.copyFileSync(envExamplePath, envPath);
    console.log('✓ Created .env file\n');
  } else {
    console.error('❌ .env.example not found!');
    process.exit(1);
  }
}

console.log('📧 Mailpit is used for E2E email capture; no email account or domain is required.\n');

// Install Playwright browsers
console.log('📦 Installing Playwright browsers...');
try {
  execSync('npx playwright install chromium', { stdio: 'inherit' });
  console.log('✓ Playwright browsers installed\n');
} catch (error) {
  console.error('❌ Failed to install Playwright browsers');
  process.exit(1);
}

// Create admin user
console.log('👤 Creating admin user...');
try {
  execSync('node scripts/createAdmin.js', { stdio: 'inherit' });
  console.log('✓ Admin user ready\n');
} catch (error) {
  console.warn('⚠️  Admin user creation failed (may already exist)\n');
}

// Check MongoDB connection
console.log('🔍 Checking MongoDB connection...');
const mongoose = require('mongoose');
const MONGO_URL = require('../backend/utils/mongoUrl');

mongoose.connect(MONGO_URL)
  .then(() => {
    console.log('✓ MongoDB connected\n');
    mongoose.disconnect();
    
    console.log('✅ E2E Testing Environment Ready!\n');
    console.log('Run tests with:');
    console.log('  npm run test:e2e          # Run all tests');
    console.log('  npm run test:e2e:ui       # Interactive UI mode');
    console.log('  npm run test:e2e:headed   # See browser in action\n');
    
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ MongoDB connection failed:', error.message);
    console.log('\nMake sure MongoDB is running:');
    console.log('  mongod --dbpath /path/to/data\n');
    process.exit(1);
  });
