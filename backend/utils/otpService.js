const nodemailer = require('nodemailer');
const sgMail = require('@sendgrid/mail');

let emailTransporter = null;

function isLocalMailpit() {
  const host = (process.env.EMAIL_HOST || '').toLowerCase();
  return ['localhost', '127.0.0.1', '::1'].includes(host)
    && Number(process.env.EMAIL_PORT) === 1025;
}

function getSendGridConfiguration() {
  const apiKey = process.env.SENDGRID_API_KEY;
  const fromEmail = process.env.SENDGRID_FROM_EMAIL;
  const isConfigured = apiKey || fromEmail || process.env.SENDGRID_FROM_NAME;

  if (!isConfigured) {
    return null;
  }
  if (!apiKey) {
    throw new Error('SendGrid is not configured. Set SENDGRID_API_KEY.');
  }
  if (!fromEmail) {
    throw new Error('SendGrid is not configured. Set SENDGRID_FROM_EMAIL to a verified sender address.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail)) {
    throw new Error('SENDGRID_FROM_EMAIL must be a valid email address.');
  }

  return {
    apiKey,
    fromEmail,
    fromName: process.env.SENDGRID_FROM_NAME || 'UrbanNest',
  };
}

function getEmailTransporter() {
  if (!emailTransporter && isLocalMailpit()) {
    emailTransporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: Number(process.env.EMAIL_PORT),
      secure: false,
    });
  }
  return emailTransporter;
}

function createMessage(email, otp, fromName) {
  const subject = 'Email Verification OTP - UrbanNest';
  const text = [
    'UrbanNest - Email Verification',
    '',
    `Your verification code is: ${otp}`,
    '',
    'This code expires in 10 minutes.',
    'If you did not request this code, you can ignore this email.',
  ].join('\n');
  const html = [
    '<div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">',
    `<h1>${fromName}</h1>`,
    '<p>Use this code to verify your email address:</p>',
    `<p style="font-size: 32px; font-weight: bold; letter-spacing: 8px;">${otp}</p>`,
    '<p>This code expires in 10 minutes. If you did not request it, you can ignore this email.</p>',
    '</div>',
  ].join('');

  return {
    to: email,
    subject,
    text,
    html,
  };
}

async function sendEmailOTP(email, otp) {
  try {
    if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) {
      throw new Error('Email verification code must be exactly six digits.');
    }

    const sendGrid = getSendGridConfiguration();
    if (sendGrid) {
      sgMail.setApiKey(sendGrid.apiKey);
      const message = createMessage(email, otp, sendGrid.fromName);
      await sgMail.send({
        ...message,
        from: {
          email: sendGrid.fromEmail,
          name: sendGrid.fromName,
        },
      });
      console.log('Email OTP accepted by SendGrid.');
      return { success: true, message: 'OTP sent through SendGrid' };
    }

    const transporter = getEmailTransporter();
    if (!transporter) {
      throw new Error(
        'Email service is not configured. Set SendGrid credentials or configure local Mailpit.'
      );
    }

    await transporter.sendMail({
      ...createMessage(email, otp, 'UrbanNest'),
      from: '"UrbanNest" <urbannest@localhost.test>',
    });
    console.log('Email OTP sent through local Mailpit.');
    return { success: true, message: 'OTP sent to local Mailpit' };
  } catch (error) {
    console.error('Email OTP error:', error);
    throw error;
  }
}

module.exports = {
  sendEmailOTP,
};
