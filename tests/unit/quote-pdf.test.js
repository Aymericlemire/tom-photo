// Vérifie les calculs TTC et la génération des devis PDF.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { createQuotePdf, quoteTotals } from '../../server/services/quote-pdf.js';
import { createInvoicePdf } from '../../server/services/invoice-pdf.js';
import { calculateQuoteInputTotals, decimalToInteger, filterQuotes } from '../../public/js/admin/quotes.js';

const quote = {
  id: 1, number: 'DEV-2099-0001', created_at: '2099-01-01T10:00:00.000Z',
  client_name: 'Client Test', client_email: 'client@example.invalid', client_phone: '',
  client_address: 'Adresse du client', service: 'Portrait', valid_until: '2099-02-01',
  payment_terms: 'Paiement à réception', notes: '',
  issuer: { name: 'Studio', address: 'Adresse du studio', registration: 'SIRET TEST', vat_number: 'TVA TEST' },
  items: [
    { description: 'Photo', quantity: 1, unit_price: 12000, vat_rate: 2000 },
    { description: 'Tirage', quantity: 2, unit_price: 1055, vat_rate: 550 }
  ]
};

test('TVA est extraite de chaque ligne TTC et les totaux sont en centimes', () => {
  assert.deepEqual(quoteTotals(quote.items), { ht: 12000, vat: 2110, ttc: 14110 });
  assert.deepEqual(quoteTotals([{ quantity: 1, unit_price: 1, vat_rate: 2000 }]), { ht: 1, vat: 0, ttc: 1 });
  assert.throws(() => quoteTotals([{ quantity: 1, unit_price: 100 }]), /TVA/);
});

test('les montants saisis acceptent au maximum deux décimales', () => {
  assert.equal(decimalToInteger('5,5'), 550);
  assert.equal(decimalToInteger('20.00'), 2000);
  assert.throws(() => decimalToInteger('5.555'));
  assert.throws(() => decimalToInteger(''));
});

test('les totaux de l’éditeur correspondent au PDF et signalent les saisies incomplètes', () => {
  assert.deepEqual(calculateQuoteInputTotals([
    { quantity: '1', unit_price: '120', vat_rate: '20' },
    { quantity: '2', unit_price: '10,55', vat_rate: '5,5' }
  ]), quoteTotals(quote.items));
  assert.throws(() => calculateQuoteInputTotals([{ quantity: '', unit_price: '120', vat_rate: '20' }]));
  assert.throws(() => calculateQuoteInputTotals([{ quantity: '1', unit_price: '120', vat_rate: '' }]));
});

test('la recherche de devis combine le client, le numéro ou l’e-mail avec le statut', () => {
  const quotes = [
    { number: 'DEV-1', client_name: 'Élodie', client_email: 'elodie@example.invalid', status: 'sent' },
    { number: 'DEV-2', client_name: 'Tom', client_email: 'tom@example.invalid', status: 'draft' }
  ];
  assert.deepEqual(filterQuotes(quotes, ' éLODIE ', 'sent'), [quotes[0]]);
  assert.deepEqual(filterQuotes(quotes, 'DEV-2', ''), [quotes[1]]);
  assert.deepEqual(filterQuotes(quotes, 'example.invalid', 'draft'), [quotes[1]]);
  assert.deepEqual(filterQuotes(quotes, 'élodie', 'draft'), []);
});

function extractText(pdf) {
  return [...pdf.toString('latin1').matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)]
    .map((match) => {
      try {
        return inflateSync(Buffer.from(match[1], 'latin1')).toString('latin1');
      } catch (error) {
        if (!['Z_DATA_ERROR', 'Z_BUF_ERROR'].includes(error.code)) throw error;
        return '';
      }
    })
    .flatMap((stream) => [...stream.matchAll(/\[([^\]]+)\] TJ/g)].map((match) =>
      new TextDecoder('windows-1252').decode(Buffer.concat(
        [...match[1].matchAll(/<([0-9a-f]+)>/gi)].map((part) => Buffer.from(part[1], 'hex'))
      ))))
    .join('\n');
}

test('la facture indique les lignes, la TVA par taux et les mentions de paiement', async () => {
  const pdf = await createInvoicePdf({
    ...quote, number: 'FAC-000001', issued_on: '2026-01-01', service_date: '2026-01-01',
    due_date: '2026-01-31', customer_type: 'business', customer_siren: '123456789',
    purchase_order: 'COM-1', discount_terms: 'Néant', late_penalties: 'Taux contractuel',
    tax_notes: '', additional_terms: 'Mention de test'
  });
  const text = extractText(pdf);
  assert.match(text, /FACTURE/);
  assert.match(text, /FAC-000001/);
  assert.match(text, /123456789/);
  assert.match(text, /COM-1/);
  assert.match(text, /TVA 20 % : base 100,00/);
  assert.match(text, /TVA 5.5 % : base 20,00/);
  assert.match(text, /TOTAL À PAYER TTC : 141,10/);
  assert.match(text, /paiement de la taxe d’après les débits/);
  assert.match(text, /Mention de test/);
});

test('la facture conserve les longues prestations et les conditions sur plusieurs pages', async () => {
  const items = Array.from({ length: 50 }, (_, index) => ({
    description: `Prestation ${index + 1} ${'détail '.repeat(30)}`,
    quantity: 1, unit_price: 12000, vat_rate: 2000
  }));
  const pdf = await createInvoicePdf({
    ...quote, number: 'FAC-000001', issued_on: '2026-01-01', service_date: '2026-01-01',
    due_date: '2026-01-31', customer_type: 'individual', customer_siren: '',
    purchase_order: '', discount_terms: 'Néant', late_penalties: '', tax_notes: '',
    additional_terms: `${'condition\n'.repeat(60)}DERNIÈRE CONDITION`, items
  });
  const text = extractText(pdf);
  assert.match(text, /Prestation 1/);
  assert.match(text, /Prestation 50/);
  assert.match(text, /DERNIÈRE CONDITION/);
  assert.match(text, /TOTAL À PAYER TTC : 6 000,00/);
  assert.ok([...pdf.toString('latin1').matchAll(/\/Type \/Page\b/g)].length > 1);
});

test('le PDF exige les informations et la TVA sans inventer celles des anciens devis', async () => {
  const pdf = await createQuotePdf(quote);
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.match(pdf.toString('latin1'), /\/Subtype \/Image/);
  assert.equal([...pdf.toString('latin1').matchAll(/\/Type \/Page\b/g)].length, 1);
  const text = extractText(pdf);
  assert.match(text, /Client Test/);
  assert.match(text, /Total HT : 120,00/);
  assert.match(text, /Total TVA : 21,10/);
  assert.match(text, /Total TTC : 141,10/);
  await assert.rejects(() => createQuotePdf({ ...quote, issuer: null }), /coordonnées professionnelles/);
  await assert.rejects(() => createQuotePdf({ ...quote, valid_until: '2099-02-31' }), /validité/);
  await assert.rejects(() => createQuotePdf({ ...quote, items: [{ description: 'Ancien', quantity: 1, unit_price: 100 }] }), /TVA/);
});

test('le devis conserve toutes les lignes et conditions sur plusieurs pages', async () => {
  const items = Array.from({ length: 50 }, (_, index) => ({
    description: `Prestation ${index + 1} - ${'description longue '.repeat(8)}`,
    quantity: 1, unit_price: 12000, vat_rate: 2000
  }));
  const pdf = await createQuotePdf({ ...quote, items, notes: `${'condition\n'.repeat(100)}DERNIERE CONDITION` });
  const text = extractText(pdf);
  assert.match(text, /Prestation 1/);
  assert.match(text, /Prestation 50/);
  assert.match(text, /DERNIERE CONDITION/);
  assert.match(text, /Page 1 \/ [2-9]/);
  const pageCount = [...pdf.toString('latin1').matchAll(/\/Type \/Page\b/g)].length;
  assert.match(text, new RegExp(`Page ${pageCount} / ${pageCount}`));
  assert.match(text, /Total TTC : 6\s000,00/);
});

test('les adresses et descriptions très longues restent lisibles sur plusieurs pages', async () => {
  const pdf = await createQuotePdf({
    ...quote,
    issuer: { ...quote.issuer, address: `${'a\n'.repeat(90)}FIN ADRESSE` },
    items: [{ description: `${'x\n'.repeat(90)}FIN DESCRIPTION`, quantity: 1, unit_price: 12000, vat_rate: 2000 }]
  });
  const text = extractText(pdf);
  assert.match(text, /FIN ADRESSE/);
  assert.match(text, /FIN DESCRIPTION/);
  assert.match(text, /Quantité : 1/);
  assert.match(text, /Total TTC : 120,00/);
});
