// Vérifie l'envoi d'un devis sans contacter une messagerie réelle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import nodemailer from 'nodemailer';

const root = fileURLToPath(new URL('../..', import.meta.url));

test('un devis envoyé contient le PDF et son suivi ne change pas si l’envoi échoue', async (t) => {
  const directory = await mkdtemp(resolve(root, '.test-quote-mail-'));
  const oldEnv = {};
  const settings = {
    EMAIL_TRANSPORT: 'gmail', GMAIL_USER: 'sender@example.invalid',
    GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret',
    GOOGLE_REFRESH_TOKEN: 'test-token', CONTACT_TO: 'studio@example.invalid'
  };
  for (const [key, value] of Object.entries(settings)) {
    oldEnv[key] = process.env[key];
    process.env[key] = value;
  }
  let database;
  t.after(async () => {
    if (database) database.db.close();
    for (const [key, value] of Object.entries(oldEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await rm(directory, { recursive: true, force: true });
  });
  await cp(resolve(root, 'server'), resolve(directory, 'server'), {
    recursive: true,
    filter: (path) => !['data', 'uploads', 'private-accounting-receipts'].includes(path.split(/[\\/]/).pop())
  });
  await mkdir(resolve(directory, 'public/images'), { recursive: true });
  await cp(resolve(root, 'public/images/logo-header.png'), resolve(directory, 'public/images/logo-header.png'));
  await mkdir(resolve(directory, 'public/js/utils'), { recursive: true });
  await cp(resolve(root, 'public/js/utils/quote-totals.js'), resolve(directory, 'public/js/utils/quote-totals.js'));
  database = await import(pathToFileURL(resolve(directory, 'server/database.js')).href);
  const { postApiAdminQuotesIdSend } = await import(pathToFileURL(resolve(directory, 'server/controllers/quotes-controller.js')).href);
  const id = database.quotes.create({
    client_name: 'Client Test', client_email: 'client@example.invalid',
    client_address: 'Adresse du client', service: 'Portrait',
    valid_until: '2099-12-31', payment_terms: 'Paiement à réception',
    issuer: { name: 'Studio', address: 'Adresse studio', registration: 'SIRET TEST', vat_number: 'TVA TEST' },
    items: [{ description: 'Séance', quantity: 1, unit_price: 12000, vat_rate: 2000 }]
  });
  let message;
  let fail = false;
  t.mock.method(nodemailer, 'createTransport', () => ({
    async sendMail(mail) {
      if (fail) throw new Error('test delivery failure');
      message = mail;
    },
    close() {}
  }));
  const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    set() { return this; },
    json(body) { this.body = body; return this; }
  });

  const first = response();
  await postApiAdminQuotesIdSend({ params: { id: String(id) } }, first);
  assert.equal(first.statusCode, 200);
  assert.equal(message.to, 'client@example.invalid');
  assert.equal(message.attachments[0].content.subarray(0, 5).toString(), '%PDF-');
  const saved = database.quotes.get(id);
  assert.equal(saved.status, 'sent');
  assert.ok(saved.sent_at);

  fail = true;
  const second = response();
  await postApiAdminQuotesIdSend({ params: { id: String(id) } }, second);
  assert.equal(second.statusCode, 502);
  assert.equal(database.quotes.get(id).sent_at, saved.sent_at);
});
