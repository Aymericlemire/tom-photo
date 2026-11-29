// Verifie la configuration SMTP et les notifications par courriel.
import test from 'node:test';
import assert from 'node:assert/strict';
import nodemailer from 'nodemailer';
import {
  emailIsConfigured,
  sendConfirmationEmail,
  sendContactEmail,
  sendReminderEmail,
  sendQuoteEmail
} from '../../server/services/email.js';

const configuredEnv = {
  SMTP_HOST: 'smtp.example.invalid',
  SMTP_PORT: '587',
  SMTP_SECURE: 'false',
  SMTP_USER: 'user',
  SMTP_PASSWORD: 'pass',
  SMTP_FROM: 'Tom Photo <no-reply@example.invalid>',
  CONTACT_TO: 'tomphoto79000@gmail.com'
};

const gmailEnv = {
  EMAIL_TRANSPORT: 'gmail',
  GMAIL_USER: 'sender@example.invalid',
  GOOGLE_CLIENT_ID: 'test-client-id',
  GOOGLE_CLIENT_SECRET: 'test-client-secret',
  GOOGLE_REFRESH_TOKEN: 'test-refresh-token',
  CONTACT_TO: 'photographer@example.invalid'
};

test('email helpers require full SMTP configuration', () => {
  assert.equal(emailIsConfigured(configuredEnv), true);
  assert.equal(emailIsConfigured({}), false);
  assert.equal(emailIsConfigured({ ...configuredEnv, SMTP_FROM: '' }), false);
  assert.equal(emailIsConfigured({ ...configuredEnv, EMAIL_TRANSPORT: 'unknown' }), false);
});

test('Gmail OAuth requires all credentials and a valid sender address', () => {
  assert.equal(emailIsConfigured(gmailEnv), true);
  for (const key of ['GMAIL_USER', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN', 'CONTACT_TO']) {
    assert.equal(emailIsConfigured({ ...gmailEnv, [key]: '' }), false, key);
  }
  assert.equal(emailIsConfigured({ ...gmailEnv, GMAIL_USER: 'invalid' }), false);
  assert.equal(emailIsConfigured({ ...configuredEnv, ...gmailEnv, GOOGLE_REFRESH_TOKEN: '' }), false);
});

const inquiry = {
  name: 'Camille',
  email: 'camille@example.invalid',
  phone: '0600000000',
  service: 'Mariage',
  date: '2099-07-01',
  time: '14:00',
  location: 'Niort',
  message: 'Je souhaite un devis.'
};

test('email helpers refuse to send when SMTP is not configured', async () => {
  await assert.rejects(() => sendContactEmail(inquiry, {}), (error) => error.status === 503);
  await assert.rejects(() => sendConfirmationEmail(inquiry, {}), (error) => error.status === 503);
  await assert.rejects(() => sendReminderEmail(inquiry, {}), (error) => error.status === 503);
});

test('Gmail OAuth sends site notifications using the configured account', async (t) => {
  const options = [];
  const messages = [];
  let closed = 0;
  t.mock.method(nodemailer, 'createTransport', (config) => {
    options.push(config);
    return {
      async sendMail(message) { messages.push(message); },
      close() { closed += 1; }
    };
  });

  await sendContactEmail(inquiry, gmailEnv);
  await sendConfirmationEmail(inquiry, gmailEnv);
  await sendReminderEmail(inquiry, gmailEnv);
  const pdf = Buffer.from('%PDF-test');
  await sendQuoteEmail({ id: 7, client_name: inquiry.name, client_email: inquiry.email, items: [] }, gmailEnv, pdf);

  assert.equal(options.length, 4);
  assert.deepEqual(options[0], {
    service: 'gmail',
    auth: {
      type: 'OAuth2',
      user: gmailEnv.GMAIL_USER,
      clientId: gmailEnv.GOOGLE_CLIENT_ID,
      clientSecret: gmailEnv.GOOGLE_CLIENT_SECRET,
      refreshToken: gmailEnv.GOOGLE_REFRESH_TOKEN
    }
  });
  assert.deepEqual(messages.map((message) => message.to), [
    gmailEnv.CONTACT_TO, inquiry.email, inquiry.email, inquiry.email
  ]);
  assert.ok(messages.every((message) => message.from === gmailEnv.GMAIL_USER));
  assert.equal(messages[0].replyTo, inquiry.email);
  assert.equal(messages[1].replyTo, gmailEnv.CONTACT_TO);
  assert.deepEqual(messages[3].attachments, [{ filename: 'devis-7.pdf', content: pdf, contentType: 'application/pdf' }]);
  assert.equal(closed, 4);
});

test('Gmail delivery errors are propagated and the transport is closed', async (t) => {
  let closed = false;
  t.mock.method(nodemailer, 'createTransport', () => ({
    async sendMail() { throw new Error('test delivery failure'); },
    close() { closed = true; }
  }));
  await assert.rejects(() => sendContactEmail(inquiry, gmailEnv), /test delivery failure/);
  assert.equal(closed, true);
});
