const mongoose = require('mongoose');
const Schema = mongoose.Schema;
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');

const userSchema = new Schema({
  username: { type: String, required: true, unique: true, trim: true, lowercase: true },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  // Retained for existing accounts; new registrations no longer collect phone numbers.
  phone: { type: String, unique: true, sparse: true, trim: true },
  password: { type: String },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  emailVerified: { type: Boolean, default: false },
  phoneVerified: { type: Boolean, default: false },
  emailOTP: { type: String },
  otpExpiry: { type: Date },
  createdAt: { type: Date, default: Date.now },
});

userSchema.statics.register = async function(username, email, password) {
  const hash = process.env.CF_WORKER === 'true'
    ? undefined
    : await bcrypt.hash(password, 12);
  const user = new this({ 
    username,
    email,
    password: hash,
    emailVerified: false
  });
  await user.save();
  return user;
};

userSchema.methods.validatePassword = function(password) {
  if (typeof this.password !== 'string') {
    return Promise.resolve(false);
  }
  return bcrypt.compare(password, this.password);
};

userSchema.methods.generateOTP = function() {
  return String(crypto.randomInt(100000, 1000000));
};

userSchema.methods.setOTP = async function(emailOTP) {
  this.emailOTP = emailOTP;
  this.otpExpiry = new Date(Date.now() + 10 * 60 * 1000);
  await this.save();
};

userSchema.methods.verifyOTP = function(emailOTP) {
  if (!this.otpExpiry || this.otpExpiry < new Date()) {
    return { success: false, message: 'OTP expired' };
  }
  if (this.emailOTP !== emailOTP) {
    return { success: false, message: 'Invalid OTP' };
  }
  return { success: true };
};

userSchema.methods.markVerified = async function() {
  this.emailVerified = true;
  this.emailOTP = undefined;
  this.otpExpiry = undefined;
  await this.save();
};

module.exports = mongoose.model('User', userSchema);
