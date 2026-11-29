// Verifie les principaux parcours HTTP avec un serveur de test isole.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';

const root = fileURLToPath(new URL('../..', import.meta.url));

async function availablePort() {
  const server = createServer();
  await new Promise((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolveListen);
  });
  const port = server.address().port;
  await new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose()));
  return port;
}

test('public and administrative API routes work with an isolated database', async (t) => {
  const directory = await mkdtemp(resolve(root, '.test-'));
  let child;
  t.after(async () => {
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill();
      await new Promise((resolveExit) => child.once('exit', resolveExit));
    }
    await rm(directory, { recursive: true, force: true });
  });

  await cp(resolve(root, 'server'), resolve(directory, 'server'), {
    recursive: true,
    filter: (path) => !['data', 'uploads', 'private-accounting-receipts'].includes(path.split(/[\\/]/).pop())
  });
  await mkdir(resolve(directory, 'public'));
  await cp(resolve(root, 'public/index.html'), resolve(directory, 'public/index.html'));
  await cp(resolve(root, 'public/admin.html'), resolve(directory, 'public/admin.html'));
  await cp(resolve(root, 'public/js'), resolve(directory, 'public/js'), { recursive: true });
  await cp(resolve(root, 'public/css'), resolve(directory, 'public/css'), { recursive: true });
  await mkdir(resolve(directory, 'public/images'));
  await cp(resolve(root, 'public/images/logo-header.png'), resolve(directory, 'public/images/logo-header.png'));

  const port = await availablePort();
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith('SMTP_') || key.startsWith('GOOGLE_') ||
        ['EMAIL_TRANSPORT', 'GMAIL_USER', 'CONTACT_TO', 'APP_ORIGIN', 'DATA_DIR', 'UPLOAD_DIR', 'RECEIPTS_DIR'].includes(key)) {
      delete env[key];
    }
  }
  Object.assign(env, {
    NODE_ENV: 'development',
    PORT: String(port),
    ADMIN_USERNAME: 'test-admin',
    ADMIN_PASSWORD_HASH: await bcrypt.hash('test-password-123', 4),
    SESSION_SECRET: 'test-secret-for-isolated-server-only'
  });
  child = spawn(process.execPath, [resolve(directory, 'server/index.js')], {
    cwd: directory, env, stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  await new Promise((resolveReady, reject) => {
    const timer = setTimeout(() => reject(new Error(`Server did not start: ${output}`)), 15000);
    child.once('error', (error) => { clearTimeout(timer); reject(error); });
    child.once('exit', () => { clearTimeout(timer); reject(new Error(`Server exited: ${output}`)); });
    child.stdout.on('data', () => {
      if (output.includes('Tom Photo disponible')) {
        clearTimeout(timer);
        resolveReady();
      }
    });
  });

  const base = `http://127.0.0.1:${port}`;
  const request = (path, options = {}) => fetch(base + path, options);
  const jsonOptions = (method, body, cookie) => ({
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body)
  });

  assert.equal((await request('/')).status, 200);
  assert.equal((await request('/admin.html')).status, 200);
  assert.equal((await request('/js/site.js')).status, 200);
  assert.equal((await request('/css/site.css')).status, 200);
  assert.equal((await request('/css/public-site.css')).status, 200);
  for (const page of ['/galerie', '/expertises', '/tarifs', '/qui-suis-je', '/contact']) {
    const response = await request(page);
    assert.equal(response.status, 200, page);
    assert.match(response.headers.get('content-type'), /text\/html/);
  }
  assert.equal((await request('/page-inexistante')).status, 404);
  assert.deepEqual(await (await request('/api/health')).json(), { ok: true });
  assert.equal((await request('/api/content')).status, 200);
  assert.equal((await request('/api/appointments/taken?month=2026-01')).status, 200);

  const protectedRoutes = [
    ['GET', '/api/admin/content'], ['PUT', '/api/admin/content'], ['POST', '/api/admin/uploads'],
    ['GET', '/api/admin/inquiries'], ['PATCH', '/api/admin/inquiries/1'], ['DELETE', '/api/admin/inquiries/1'],
    ['POST', '/api/admin/inquiries/1/notify'], ['POST', '/api/admin/reminders/run'],
    ['GET', '/api/admin/crm'], ['POST', '/api/admin/crm'], ['PATCH', '/api/admin/crm/1'],
    ['POST', '/api/admin/crm/1/activities'], ['PATCH', '/api/admin/crm/1/activities/1'], ['DELETE', '/api/admin/crm/1/activities/1'],
    ['GET', '/api/admin/appointments'], ['POST', '/api/admin/appointments'], ['PATCH', '/api/admin/appointments/1'],
    ['DELETE', '/api/admin/appointments/1'], ['PATCH', '/api/admin/appointments/1/paid'],
    ['GET', '/api/admin/quotes'], ['POST', '/api/admin/quotes'], ['PATCH', '/api/admin/quotes/1'],
    ['GET', '/api/admin/quote-settings'], ['PUT', '/api/admin/quote-settings'], ['GET', '/api/admin/quotes/1/pdf'],
    ['GET', '/api/admin/quote-catalog'], ['POST', '/api/admin/quote-catalog'], ['PUT', '/api/admin/quote-catalog/1'], ['DELETE', '/api/admin/quote-catalog/1'],
    ['DELETE', '/api/admin/quotes/1'], ['POST', '/api/admin/quotes/1/send'],
    ['GET', '/api/admin/invoices'], ['POST', '/api/admin/invoices'],
    ['GET', '/api/admin/invoices/1/pdf'], ['POST', '/api/admin/invoices/1/payments'],
    ['GET', '/api/admin/accounting'], ['GET', '/api/admin/accounting/entries'], ['POST', '/api/admin/accounting/entries'],
    ['PUT', '/api/admin/accounting/entries/1'], ['DELETE', '/api/admin/accounting/entries/1'],
    ['POST', '/api/admin/accounting/receipts'], ['GET', '/api/admin/accounting/receipts/example.pdf'],
    ['POST', '/api/admin/logout']
  ];
  for (const [method, path] of protectedRoutes) {
    const response = await request(path, { method });
    assert.equal(response.status, 401, `${method} ${path}`);
  }

  const contact = {
    name: 'Test Client', email: 'test@example.invalid', phone: '', service: 'Portrait',
    date: '', time: '', location: '', message: 'Demande de test.', website: ''
  };
  const sent = await request('/api/contact', jsonOptions('POST', contact));
  assert.equal(sent.status, 202);
  assert.match((await sent.json()).message, /enregistrée/);
  assert.equal((await request('/api/contact', jsonOptions('POST', {}))).status, 400);

  const login = await request('/api/admin/login', jsonOptions('POST', {
    username: 'test-admin', password: 'test-password-123'
  }));
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const authenticated = { headers: { Cookie: cookie } };
  const inquiries = await (await request('/api/admin/inquiries', authenticated)).json();
  assert.equal(inquiries.total, 1);
  assert.equal(inquiries.items[0].data.name, contact.name);
  const id = inquiries.items[0].id;
  assert.equal((await request(`/api/admin/inquiries/${id}`, jsonOptions('PATCH', { status: 'contacted' }, cookie))).status, 200);

  const content = await (await request('/api/admin/content', authenticated)).json();
  content.home.title = 'Titre de test';
  const image = new FormData();
  image.append('kind', 'image');
  image.append('file', new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lAAAAABJRU5ErkJggg==', 'base64')], { type: 'image/png' }), 'test.png');
  const uploadResponse = await request('/api/admin/uploads', { method: 'POST', headers: { Cookie: cookie }, body: image });
  assert.equal(uploadResponse.status, 201);
  const upload = await uploadResponse.json();
  content.gallery.cards.push({ title: 'Image de test', image: upload.url, description: '', category: content.gallery.categories[0], group: '', type: 'photo', video: '' });
  assert.equal((await request('/api/admin/content', jsonOptions('PUT', content, cookie))).status, 200);
  const published = await (await request('/api/content')).json();
  assert.equal(published.home.title, 'Titre de test');
  assert.equal(published.gallery.cards.at(-1).image, upload.url);
  assert.equal((await request(upload.url)).status, 200);
  const crmList = await (await request('/api/admin/crm', authenticated)).json();
  const inquiryContact = crmList.items.find((item) => item.email === contact.email);
  assert.ok(inquiryContact);
  assert.equal(inquiryContact.history[0].kind, 'inquiry');
  const newContact = { name: 'Client CRM', email: 'crm@example.invalid', phone: '', company: '', stage: 'lead', notes: '' };
  const created = await (await request('/api/admin/crm', jsonOptions('POST', newContact, cookie))).json();
  assert.equal(created.created, true);
  const crmId = created.contact.id;
  const duplicate = await (await request('/api/admin/crm', jsonOptions('POST', newContact, cookie))).json();
  assert.equal(duplicate.created, false);
  assert.equal(duplicate.contact.id, crmId);
  assert.equal((await request(`/api/admin/crm/${crmId}`, jsonOptions('PATCH', { stage: 'qualified', notes: 'À recontacter' }, cookie))).status, 200);
  const stageOnly = await request(`/api/admin/crm/${crmId}`, jsonOptions('PATCH', { stage: 'booked' }, cookie));
  assert.equal(stageOnly.status, 200);
  const activityResponse = await request(`/api/admin/crm/${crmId}/activities`, jsonOptions('POST', {
    kind: 'task', title: 'Rappeler le client', details: '', due_date: '2099-01-01'
  }, cookie));
  assert.equal(activityResponse.status, 201);
  const activityId = (await activityResponse.json()).activity.id;
  assert.equal((await request(`/api/admin/crm/${crmId}/activities/${activityId}`, jsonOptions('PATCH', { completed: true }, cookie))).status, 200);
  let savedContact = (await (await request('/api/admin/crm', authenticated)).json()).items.find((item) => item.id === crmId);
  assert.equal(savedContact.stage, 'booked');
  assert.equal(savedContact.email, newContact.email);
  assert.equal(savedContact.notes, 'À recontacter');
  assert.ok(savedContact.activities[0].completed_at);
  assert.equal((await request(`/api/admin/crm/${crmId}/activities/${activityId}`, { method: 'DELETE', headers: { Cookie: cookie } })).status, 204);
  savedContact = (await (await request('/api/admin/crm', authenticated)).json()).items.find((item) => item.id === crmId);
  assert.equal(savedContact.activities.length, 0);
  for (const path of ['/api/admin/crm', '/api/admin/appointments', '/api/admin/quotes',
    '/api/admin/accounting', '/api/admin/accounting/entries']) {
    assert.equal((await request(path, authenticated)).status, 200, path);
  }
  const issuer = { name: 'Studio Test', address: 'Adresse du studio', registration: 'SIRET TEST', vat_number: 'TVA TEST' };
  assert.equal((await request('/api/admin/quote-settings', jsonOptions('PUT', issuer, cookie))).status, 200);
  const catalogInput = { description: 'Séance', unit_price: 12000, vat_rate: 2000 };
  assert.equal((await request('/api/admin/quote-catalog', jsonOptions('POST', { ...catalogInput, vat_rate: 10001 }, cookie))).status, 400);
  const catalogResponse = await request('/api/admin/quote-catalog', jsonOptions('POST', catalogInput, cookie));
  assert.equal(catalogResponse.status, 201);
  const catalogItem = (await catalogResponse.json()).item;
  assert.equal((await (await request('/api/admin/quote-catalog', authenticated)).json()).items.length, 1);
  const quoteInput = {
    client_name: 'Client Test', client_email: 'quote@example.invalid', client_phone: '',
    client_address: 'Adresse du client', service: 'Portrait', valid_until: '2099-12-31',
    payment_terms: 'Paiement à réception', notes: '',
    items: [{ ...catalogInput, quantity: 2 }]
  };
  const quoteResponse = await request('/api/admin/quotes', jsonOptions('POST', quoteInput, cookie));
  assert.equal(quoteResponse.status, 201);
  const quote = (await quoteResponse.json()).quote;
  assert.equal(quote.total, 24000);
  assert.deepEqual(quote.issuer, issuer);
  const listedQuotes = await (await request('/api/admin/quotes', authenticated)).json();
  assert.equal(listedQuotes.items[0].items[0].vat_rate, 2000);
  const pdfResponse = await request(`/api/admin/quotes/${quote.id}/pdf`, authenticated);
  assert.equal(pdfResponse.status, 200);
  assert.match(pdfResponse.headers.get('content-type'), /application\/pdf/);
  assert.match(pdfResponse.headers.get('content-disposition'), /^attachment/);
  assert.equal(Buffer.from(await pdfResponse.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
  const previewResponse = await request(`/api/admin/quotes/${quote.id}/pdf?preview=1`, authenticated);
  assert.equal(previewResponse.status, 200);
  assert.match(previewResponse.headers.get('content-disposition'), /^inline/);
  assert.equal((await request(`/api/admin/quote-catalog/${catalogItem.id}`, jsonOptions('PUT', {
    ...catalogInput, unit_price: 15000
  }, cookie))).status, 200);
  assert.equal((await request(`/api/admin/quote-catalog/${catalogItem.id}`, { method: 'DELETE', headers: { Cookie: cookie } })).status, 204);
  assert.equal((await request(`/api/admin/quote-catalog/${catalogItem.id}`, { method: 'DELETE', headers: { Cookie: cookie } })).status, 404);
  const unchangedQuote = (await (await request('/api/admin/quotes', authenticated)).json()).items.find((item) => item.id === quote.id);
  assert.equal(unchangedQuote.items[0].unit_price, 12000);
  const oldQuote = (await (await request('/api/admin/quotes', jsonOptions('POST', {
    ...quoteInput, items: [{ description: 'Ancienne ligne', quantity: 1, unit_price: 1000 }]
  }, cookie))).json()).quote;
  const oldPdf = await request(`/api/admin/quotes/${oldQuote.id}/pdf`, authenticated);
  assert.equal(oldPdf.status, 400);
  assert.match((await oldPdf.json()).error, /TVA/);
  assert.equal((await request(`/api/admin/quotes/${quote.id}`, jsonOptions('PATCH', { status: 'sent' }, cookie))).status, 200);
  assert.equal((await request(`/api/admin/quotes/${oldQuote.id}`, jsonOptions('PATCH', { status: 'accepted' }, cookie))).status, 200);
  let quoteStats = (await (await request('/api/admin/quotes', authenticated)).json()).stats;
  assert.equal(quoteStats.amounts.sent, 24000);
  assert.equal(quoteStats.amounts_ht.sent, 20000);
  assert.equal(quoteStats.amounts.accepted, 1000);
  assert.equal(quoteStats.amounts_ht.accepted, 0);
  assert.equal(quoteStats.ht_unavailable.accepted, 1);
  assert.equal((await request(`/api/admin/quotes/${oldQuote.id}`, jsonOptions('PATCH', {
    items: [{ description: 'Ancienne ligne', quantity: 1, unit_price: 1000, vat_rate: 550 }]
  }, cookie))).status, 200);
  quoteStats = (await (await request('/api/admin/quotes', authenticated)).json()).stats;
  assert.equal(quoteStats.amounts_ht.accepted, 948);
  assert.equal(quoteStats.ht_unavailable.accepted, 0);
  assert.equal((await request(`/api/admin/quotes/${oldQuote.id}/pdf`, authenticated)).status, 200);
  const invoiceIssuer = { ...issuer, registration: '12345678901234' };
  assert.equal((await request(`/api/admin/quotes/${quote.id}`, jsonOptions('PATCH', { status: 'accepted', issuer: invoiceIssuer }, cookie))).status, 200);
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const invoiceInput = {
    quote_id: quote.id, customer_type: 'business', customer_siren: '123456789', purchase_order: '',
    service_date: date, due_date: '9999-12-31', discount_terms: 'Néant',
    late_penalties: 'Taux contractuel', tax_notes: '', additional_terms: '', service_only: true
  };
  assert.equal((await request('/api/admin/invoices', jsonOptions('POST', { ...invoiceInput, service_only: false }, cookie))).status, 400);
  assert.equal((await request('/api/admin/invoices', jsonOptions('POST', { ...invoiceInput, customer_siren: '' }, cookie))).status, 400);
  const invoiceResponse = await request('/api/admin/invoices', jsonOptions('POST', invoiceInput, cookie));
  assert.equal(invoiceResponse.status, 201);
  const invoice = (await invoiceResponse.json()).invoice;
  assert.equal(invoice.number, 'FAC-000001');
  assert.equal(invoice.total, 24000);
  const invoicePdfResponse = await request(`/api/admin/invoices/${invoice.id}/pdf`, authenticated);
  assert.equal(invoicePdfResponse.status, 200);
  const invoicePdf = Buffer.from(await invoicePdfResponse.arrayBuffer());
  assert.equal(invoicePdf.subarray(0, 5).toString(), '%PDF-');
  assert.equal((await request('/api/admin/invoices', jsonOptions('POST', invoiceInput, cookie))).status, 409);
  assert.equal((await request(`/api/admin/quotes/${quote.id}`, jsonOptions('PATCH', { client_name: 'Nom modifié' }, cookie))).status, 200);
  assert.deepEqual(Buffer.from(await (await request(`/api/admin/invoices/${invoice.id}/pdf`, authenticated)).arrayBuffer()), invoicePdf);
  assert.equal((await (await request('/api/admin/invoices', authenticated)).json()).items[0].client_name, 'Client Test');
  const payment = { amount: 10000, paid_on: date, method: 'Virement', client_token: 'd2a521c4-354c-4a0f-87be-5c0b9f289051' };
  assert.equal((await request(`/api/admin/invoices/${invoice.id}/payments`, jsonOptions('POST', payment, cookie))).status, 201);
  assert.equal((await request(`/api/admin/invoices/${invoice.id}/payments`, jsonOptions('POST', payment, cookie))).status, 201);
  assert.equal((await request(`/api/admin/invoices/${invoice.id}/payments`, jsonOptions('POST', { ...payment, amount: 1 }, cookie))).status, 409);
  const secondPayment = { ...payment, client_token: 'b6f2a089-e706-4390-9958-ea2766f4a1f2' };
  assert.equal((await request(`/api/admin/invoices/${invoice.id}/payments`, jsonOptions('POST', { ...secondPayment, amount: 14001 }, cookie))).status, 400);
  assert.equal((await request(`/api/admin/invoices/${invoice.id}/payments`, jsonOptions('POST', { ...secondPayment, amount: 14000 }, cookie))).status, 201);
  const savedInvoice = (await (await request('/api/admin/invoices', authenticated)).json()).items[0];
  assert.deepEqual(savedInvoice.payments.map((entry) => entry.amount), [10000, 14000]);
  const receipt = new FormData();
  receipt.append('kind', 'image');
  receipt.append('file', new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lAAAAABJRU5ErkJggg==', 'base64')], { type: 'image/png' }), 'receipt.png');
  const receiptResponse = await request('/api/admin/accounting/receipts', { method: 'POST', headers: { Cookie: cookie }, body: receipt });
  assert.equal(receiptResponse.status, 201);
  const receiptUrl = (await receiptResponse.json()).url;
  assert.equal((await request(receiptUrl)).status, 401);
  assert.equal((await request(receiptUrl, authenticated)).status, 200);
  const expense = {
    type: 'expense', description: 'Matériel', category: 'Studio', counterparty: 'Fournisseur test',
    amount: 12000, vat_rate: 20, entry_date: '2099-01-15', payment_date: '',
    receipt_url: receiptUrl, notes: ''
  };
  const expenseResponse = await request('/api/admin/accounting/entries', jsonOptions('POST', expense, cookie));
  assert.equal(expenseResponse.status, 201);
  const expenseId = (await expenseResponse.json()).entry.id;
  let expenses = await (await request('/api/admin/accounting/entries?year=2099&type=expense', authenticated)).json();
  assert.equal(expenses.entries[0].receipt_url, receiptUrl);
  assert.equal(expenses.summary.expense.total, 12000);
  assert.equal((await request(`/api/admin/accounting/entries/${expenseId}`, jsonOptions('PUT', { ...expense, amount: 15000 }, cookie))).status, 200);
  expenses = await (await request('/api/admin/accounting/entries?year=2099&type=expense', authenticated)).json();
  assert.equal(expenses.summary.expense.total, 15000);
  assert.equal((await request(`/api/admin/accounting/entries/${expenseId}`, { method: 'DELETE', headers: { Cookie: cookie } })).status, 204);
  assert.equal((await request(receiptUrl, authenticated)).status, 200);
  assert.equal((await request('/api/admin/logout', { method: 'POST', headers: { Cookie: cookie } })).status, 204);
  assert.equal((await request('/api/admin/inquiries', authenticated)).status, 401);
});
