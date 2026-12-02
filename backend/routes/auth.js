const express = require('express');
const router = express.Router();
const passport = require('passport');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const User = require('../models/user');
const { sendEmailOTP } = require('../utils/otpService');
const {
  normalizeIdentifier,
  buildUserIdentifierQuery,
  buildRegistrationDuplicateQuery,
} = require('../utils/userIdentity');

const loginOtpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
});
const loginOtpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

function isRegistrationVerified(user) {
  return Boolean(user && (user.emailVerified || user.phoneVerified));
}

function workerUsesEmailOTP() {
  return process.env.CF_WORKER === 'true';
}

function disablePasswordResetOnWorker(req, res, next) {
  if (workerUsesEmailOTP()) {
    req.flash('error', 'This deployment uses one-time email codes instead of passwords.');
    return res.redirect('/auth/login');
  }
  next();
}

function workerOtpRequestLimiter(req, res, next) {
  if (workerUsesEmailOTP()) {
    return loginOtpRequestLimiter(req, res, next);
  }
  next();
}

async function discardUnverifiedUser(user) {
  if (isRegistrationVerified(user)) {
    return false;
  }

  const result = await User.deleteOne({
    _id: user._id,
    emailVerified: { $ne: true },
    phoneVerified: { $ne: true },
  });
  return result.deletedCount === 1;
}

router.get('/register', (req, res) => {
  res.render('auth/register');
});

router.post('/register', async (req, res, next) => {
  let pendingUser;
  try {
    const username = normalizeIdentifier(req.body.username);
    const email = normalizeIdentifier(req.body.email);
    const { password, confirmPassword } = req.body;

    // Validation
    if (!username || !email || (!workerUsesEmailOTP() && !password)) {
      req.flash('error', 'All fields are required');
      return res.redirect('/auth/register');
    }

    if (!workerUsesEmailOTP() && password !== confirmPassword) {
      req.flash('error', 'Passwords do not match');
      return res.redirect('/auth/register');
    }

    if (!workerUsesEmailOTP() && password.length < 6) {
      req.flash('error', 'Password must be at least 6 characters');
      return res.redirect('/auth/register');
    }

    // Check if user already exists
    const existingUser = await User.findOne(buildRegistrationDuplicateQuery(username, email));

    if (existingUser) {
      if (normalizeIdentifier(existingUser.username) === username) {
        req.flash('error', 'Username already exists');
      } else if (normalizeIdentifier(existingUser.email) === email) {
        req.flash('error', 'Email already registered');
      }
      return res.redirect('/auth/register');
    }

    // Create user (unverified)
    const user = await User.register(username, email, password);
    pendingUser = user;

    const emailOTP = user.generateOTP();
    await user.setOTP(emailOTP);
    await sendEmailOTP(email, emailOTP);

    // Store user ID in session for verification
    req.session.pendingUserId = user._id.toString();

    req.flash('success', 'Verification code sent to your email. Enter it to complete registration.');
    res.redirect('/auth/verify-otp');
  } catch (err) {
    console.error('Registration error:', err);
    if (pendingUser && !isRegistrationVerified(pendingUser)) {
      try {
        await discardUnverifiedUser(pendingUser);
        delete req.session.pendingUserId;
      } catch (cleanupError) {
        console.error('Failed to remove incomplete registration:', cleanupError);
        req.flash('error', 'Registration failed and the incomplete account could not be removed. Please try again later.');
        return res.redirect('/auth/register');
      }
    }
    if (err.code === 11000) {
      req.flash('error', 'Username or email is already registered');
      return res.redirect('/auth/register');
    }
    req.flash('error', err.message || 'Registration failed');
    res.redirect('/auth/register');
  }
});

router.get('/verify-otp', (req, res) => {
  if (!req.session.pendingUserId) {
    req.flash('error', 'No pending registration found');
    return res.redirect('/auth/register');
  }
  res.render('auth/verify-otp');
});

router.post('/verify-otp', async (req, res) => {
  try {
    const { emailOTP } = req.body;
    const userId = req.session.pendingUserId;

    if (!userId) {
      req.flash('error', 'No pending registration found');
      return res.redirect('/auth/register');
    }

    const user = await User.findById(userId);
    if (!user) {
      req.flash('error', 'User not found');
      return res.redirect('/auth/register');
    }

    const result = user.verifyOTP(emailOTP);
    if (!result.success) {
      await discardUnverifiedUser(user);
      delete req.session.pendingUserId;
      req.flash('error', `${result.message}. Your incomplete account was removed; please register again.`);
      return res.redirect('/auth/register');
    }

    // Mark user as verified
    await user.markVerified();

    // Clear pending registration
    delete req.session.pendingUserId;

    req.flash('success', 'Registration successful! Please log in.');
    res.redirect('/auth/login');
  } catch (err) {
    console.error('OTP verification error:', err);
    req.flash('error', 'Verification failed. Please try again.');
    res.redirect('/auth/verify-otp');
  }
});

router.post('/resend-otp', async (req, res) => {
  let user;
  try {
    const userId = req.session.pendingUserId;

    if (!userId) {
      req.flash('error', 'No pending registration found');
      return res.redirect('/auth/register');
    }

    user = await User.findById(userId);
    if (!user) {
      req.flash('error', 'User not found');
      return res.redirect('/auth/register');
    }

    const emailOTP = user.generateOTP();
    await user.setOTP(emailOTP);
    await sendEmailOTP(user.email, emailOTP);

    req.flash('success', 'Verification code resent successfully');
    res.redirect('/auth/verify-otp');
  } catch (err) {
    console.error('Resend OTP error:', err);
    if (user && !isRegistrationVerified(user)) {
      try {
        await discardUnverifiedUser(user);
        delete req.session.pendingUserId;
        req.flash('error', 'Email delivery failed. Your incomplete account was removed; please register again.');
        return res.redirect('/auth/register');
      } catch (cleanupError) {
        console.error('Failed to remove incomplete registration after resend error:', cleanupError);
        req.flash('error', 'Email delivery failed and the incomplete account could not be removed. Please try again later.');
        return res.redirect('/auth/verify-otp');
      }
    }
    req.flash('error', 'Failed to resend OTP');
    res.redirect('/auth/verify-otp');
  }
});

router.get('/login', (req, res) => {
  res.render('auth/login');
});

// ─── Forgot Password ───────────────────────────────────────────────────────

router.get('/forgot-password', disablePasswordResetOnWorker, (req, res) => {
  res.render('auth/forgot-password');
});

router.post('/forgot-password', disablePasswordResetOnWorker, async (req, res) => {
  try {
    const email = normalizeIdentifier(req.body.email);

    if (!email) {
      req.flash('error', 'Email is required');
      return res.redirect('/auth/forgot-password');
    }

    const user = await User.findOne({ email });

    // Always show the same message to prevent email enumeration
    if (!user) {
      req.flash('success', 'If that email is registered, a reset code has been sent.');
      return res.redirect('/auth/forgot-password');
    }

    if (!isRegistrationVerified(user)) {
      req.flash('error', 'This account has not been verified yet. Please complete registration first.');
      return res.redirect('/auth/forgot-password');
    }

    const otp = user.generateOTP();
    await user.setOTP(otp);
    await sendEmailOTP(email, otp);

    req.session.resetUserId = user._id.toString();

    req.flash('success', 'A 6-digit reset code has been sent to your email.');
    res.redirect('/auth/reset-verify-otp');
  } catch (err) {
    console.error('Forgot password error:', err);
    req.flash('error', 'Something went wrong. Please try again.');
    res.redirect('/auth/forgot-password');
  }
});

// Step 2 – verify OTP sent to email
router.get('/reset-verify-otp', disablePasswordResetOnWorker, (req, res) => {
  if (!req.session.resetUserId) {
    req.flash('error', 'Session expired. Please start again.');
    return res.redirect('/auth/forgot-password');
  }
  res.render('auth/reset-verify-otp');
});

router.post('/reset-verify-otp', disablePasswordResetOnWorker, async (req, res) => {
  try {
    const { emailOTP } = req.body;
    const userId = req.session.resetUserId;

    if (!userId) {
      req.flash('error', 'Session expired. Please start again.');
      return res.redirect('/auth/forgot-password');
    }

    const user = await User.findById(userId);
    if (!user) {
      req.flash('error', 'User not found.');
      return res.redirect('/auth/forgot-password');
    }

    const result = user.verifyOTP(emailOTP);
    if (!result.success) {
      req.flash(
        'error',
        result.message === 'OTP expired'
          ? 'Code expired. Please request a new one.'
          : 'Invalid code. Please try again.'
      );
      return res.redirect('/auth/reset-verify-otp');
    }

    user.emailOTP = undefined;
    user.otpExpiry = undefined;
    await user.save();

    // Mark session as OTP-verified so reset page is accessible
    req.session.resetVerified = true;

    res.redirect('/auth/reset-password');
  } catch (err) {
    console.error('Reset OTP verify error:', err);
    req.flash('error', 'Verification failed. Please try again.');
    res.redirect('/auth/reset-verify-otp');
  }
});

router.post('/reset-resend-otp', disablePasswordResetOnWorker, async (req, res) => {
  try {
    const userId = req.session.resetUserId;
    if (!userId) {
      req.flash('error', 'Session expired. Please start again.');
      return res.redirect('/auth/forgot-password');
    }

    const user = await User.findById(userId);
    if (!user) {
      req.flash('error', 'User not found.');
      return res.redirect('/auth/forgot-password');
    }

    const otp = user.generateOTP();
    await user.setOTP(otp);
    await sendEmailOTP(user.email, otp);

    req.flash('success', 'A new reset code has been sent to your email.');
    res.redirect('/auth/reset-verify-otp');
  } catch (err) {
    console.error('Reset resend OTP error:', err);
    req.flash('error', 'Failed to resend code. Please try again.');
    res.redirect('/auth/reset-verify-otp');
  }
});

// Step 3 – set new password
router.get('/reset-password', disablePasswordResetOnWorker, (req, res) => {
  if (!req.session.resetUserId || !req.session.resetVerified) {
    req.flash('error', 'Session expired. Please start again.');
    return res.redirect('/auth/forgot-password');
  }
  res.render('auth/reset-password');
});

router.post('/reset-password', disablePasswordResetOnWorker, async (req, res) => {
  try {
    const { password, confirmPassword } = req.body;
    const userId = req.session.resetUserId;

    if (!userId || !req.session.resetVerified) {
      req.flash('error', 'Session expired. Please start again.');
      return res.redirect('/auth/forgot-password');
    }

    if (!password || !confirmPassword) {
      req.flash('error', 'Both fields are required.');
      return res.redirect('/auth/reset-password');
    }

    if (password !== confirmPassword) {
      req.flash('error', 'Passwords do not match.');
      return res.redirect('/auth/reset-password');
    }

    if (password.length < 6) {
      req.flash('error', 'Password must be at least 6 characters.');
      return res.redirect('/auth/reset-password');
    }

    const user = await User.findById(userId);
    if (!user) {
      req.flash('error', 'User not found.');
      return res.redirect('/auth/forgot-password');
    }

    user.password = await bcrypt.hash(password, 12);
    await user.save();

    // Clean up session
    delete req.session.resetUserId;
    delete req.session.resetVerified;

    req.flash('success', 'Password changed successfully! Please sign in with your new password.');
    res.redirect('/auth/login');
  } catch (err) {
    console.error('Reset password error:', err);
    req.flash('error', 'Failed to reset password. Please try again.');
    res.redirect('/auth/reset-password');
  }
});

router.post('/login', workerOtpRequestLimiter, async (req, res, next) => {
  try {
    const username = normalizeIdentifier(req.body.username);

    if (workerUsesEmailOTP()) {
      const user = await User.findOne(buildUserIdentifierQuery(username));
      if (!user || !user.emailVerified) {
        req.flash('error', 'No verified account was found for that username or email.');
        return res.redirect('/auth/login');
      }

      const emailOTP = user.generateOTP();
      await user.setOTP(emailOTP);
      await sendEmailOTP(user.email, emailOTP);
      req.session.pendingLoginUserId = user._id.toString();
      req.session.pendingLoginAdmin = false;
      req.flash('success', 'A one-time sign-in code was sent to your email.');
      return res.redirect('/auth/login-verify-otp');
    }

    // Check if user is verified
    const user = await User.findOne(buildUserIdentifierQuery(username));
    if (user && !isRegistrationVerified(user)) {
      req.flash('error', 'Please verify your account first');
      return res.redirect('/auth/login');
    }

    passport.authenticate('local', {
      failureRedirect: '/auth/login',
      failureFlash: true
    })(req, res, () => {
      req.flash('success', 'Welcome back!');
      res.redirect('/listings');
    });
  } catch (err) {
    next(err);
  }
});

router.get('/login-verify-otp', (req, res) => {
  if (!req.session.pendingLoginUserId) {
    req.flash('error', 'No sign-in code request found. Please sign in again.');
    return res.redirect('/auth/login');
  }
  res.render('auth/login-verify-otp', {
    isAdminLogin: Boolean(req.session.pendingLoginAdmin),
  });
});

router.post('/login-verify-otp', loginOtpVerifyLimiter, async (req, res, next) => {
  try {
    const userId = req.session.pendingLoginUserId;
    if (!userId) {
      req.flash('error', 'No sign-in code request found. Please sign in again.');
      return res.redirect('/auth/login');
    }

    const user = await User.findById(userId);
    if (!user || !user.emailVerified) {
      delete req.session.pendingLoginUserId;
      delete req.session.pendingLoginAdmin;
      req.flash('error', 'This account cannot sign in with email verification.');
      return res.redirect('/auth/login');
    }

    const adminOnly = Boolean(req.session.pendingLoginAdmin);
    if (adminOnly && user.role !== 'admin') {
      delete req.session.pendingLoginUserId;
      delete req.session.pendingLoginAdmin;
      req.flash('error', 'Access denied. Admin credentials required.');
      return res.redirect('/auth/admin/login');
    }

    const result = user.verifyOTP(req.body.emailOTP);
    if (!result.success) {
      req.flash('error', result.message === 'OTP expired' ? 'Code expired. Request a new one.' : 'Invalid code.');
      return res.redirect('/auth/login-verify-otp');
    }

    user.emailOTP = undefined;
    user.otpExpiry = undefined;
    await user.save();
    delete req.session.pendingLoginUserId;
    delete req.session.pendingLoginAdmin;

    req.login(user, (err) => {
      if (err) return next(err);
      req.flash('success', adminOnly ? `Welcome, Admin ${user.username}!` : 'Welcome back!');
      res.redirect('/listings');
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login-resend-otp', workerOtpRequestLimiter, async (req, res) => {
  try {
    if (!workerUsesEmailOTP()) {
      return res.redirect('/auth/login');
    }

    const userId = req.session.pendingLoginUserId;
    if (!userId) {
      req.flash('error', 'No sign-in code request found. Please sign in again.');
      return res.redirect('/auth/login');
    }

    const user = await User.findById(userId);
    if (!user || !user.emailVerified) {
      delete req.session.pendingLoginUserId;
      delete req.session.pendingLoginAdmin;
      req.flash('error', 'This account cannot sign in with email verification.');
      return res.redirect('/auth/login');
    }

    const emailOTP = user.generateOTP();
    await user.setOTP(emailOTP);
    await sendEmailOTP(user.email, emailOTP);
    req.flash('success', 'A new one-time sign-in code was sent to your email.');
    res.redirect('/auth/login-verify-otp');
  } catch (err) {
    console.error('Sign-in OTP resend error:', err);
    req.flash('error', 'Could not resend the sign-in code. Please try again later.');
    res.redirect('/auth/login-verify-otp');
  }
});

// ─── Admin Login ───────────────────────────────────────────────────────────

router.get('/admin/login', (req, res) => {
  if (req.isAuthenticated && req.isAuthenticated() && req.user.role === 'admin') {
    return res.redirect('/listings');
  }
  res.render('auth/admin-login');
});

router.post('/admin/login', workerOtpRequestLimiter, async (req, res, next) => {
  try {
    const identifier = normalizeIdentifier(req.body.username);
    const user = await User.findOne(buildUserIdentifierQuery(identifier));

    if (workerUsesEmailOTP()) {
      if (!user || user.role !== 'admin' || !user.emailVerified) {
        req.flash('error', 'Invalid admin credentials');
        return res.redirect('/auth/admin/login');
      }

      const emailOTP = user.generateOTP();
      await user.setOTP(emailOTP);
      await sendEmailOTP(user.email, emailOTP);
      req.session.pendingLoginUserId = user._id.toString();
      req.session.pendingLoginAdmin = true;
      req.flash('success', 'A one-time admin sign-in code was sent to your email.');
      return res.redirect('/auth/login-verify-otp');
    }

    if (!user) {
      req.flash('error', 'Invalid admin credentials');
      return res.redirect('/auth/admin/login');
    }

    if (user.role !== 'admin') {
      req.flash('error', 'Access denied. Admin credentials required.');
      return res.redirect('/auth/admin/login');
    }

    const validPassword = await user.validatePassword(String(req.body.password || ''));
    if (!validPassword) {
      req.flash('error', 'Invalid admin credentials');
      return res.redirect('/auth/admin/login');
    }

    req.login(user, (err) => {
      if (err) return next(err);
      req.flash('success', `Welcome, Admin ${req.user.username}! 🛡️`);
      res.redirect('/listings');
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res, next) => {
  req.logout(err => {
    if (err) return next(err);
    req.flash('success', 'Logged out successfully');
    res.redirect('/listings');
  });
});

module.exports = router;