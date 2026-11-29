// Génère le document figé au moment de l'émission d'une facture.
import PDFDocument from 'pdfkit';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PUBLIC_DIRECTORY } from '../config/paths.js';
import { quoteTotals } from '../utils/quote-totals.js';

const euro = (cents) => `${(cents / 100).toLocaleString('fr-FR', {
  minimumFractionDigits: 2, maximumFractionDigits: 2
}).replace(/[\u00a0\u202f]/g, ' ')} €`;

export async function createInvoicePdf(invoice) {
  const logo = await readFile(resolve(PUBLIC_DIRECTORY, 'images', 'logo-header.png'));
  const doc = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true, info: { Title: `Facture ${invoice.number}` } });
  const chunks = [];
  const complete = new Promise((resolvePdf, reject) => {
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolvePdf(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  const width = doc.page.width - 96;
  doc.rect(0, 0, doc.page.width, 105).fill('#302117');
  doc.image(logo, 48, 20, { fit: [154, 57] });
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(22).text('FACTURE', 300, 24, { width: width - 252, align: 'right' });
  doc.font('Helvetica').fontSize(10).text(invoice.number, 300, 55, { width: width - 252, align: 'right' });
  doc.x = 48;
  doc.y = 125;
  doc.fillColor('#33271f').font('Helvetica').fontSize(10);
  const block = (title, text) => {
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#8a6847').text(title);
    doc.moveDown(0.3).font('Helvetica').fontSize(10).fillColor('#33271f').text(text);
    doc.moveDown();
  };
  block('ÉMETTEUR', `${invoice.issuer.name} EI\n${invoice.issuer.address}\nSIRET : ${invoice.issuer.registration}\nTVA : ${invoice.issuer.vat_number}`);
  block('CLIENT', [
    invoice.client_name, invoice.client_address, invoice.client_email,
    invoice.customer_type === 'business' ? `SIREN : ${invoice.customer_siren}` : '',
    invoice.purchase_order ? `Bon de commande : ${invoice.purchase_order}` : ''
  ].filter(Boolean).join('\n'));
  block('DATES ET OPÉRATION', [
    `Date d'émission : ${invoice.issued_on}`,
    `Date de fin de prestation : ${invoice.service_date}`,
    `Date limite de paiement : ${invoice.due_date}`,
    'Nature de l’opération : prestation de services'
  ].join('\n'));
  doc.font('Helvetica-Bold').fontSize(11).text('DÉTAIL DES PRESTATIONS').moveDown(0.5);
  const byRate = new Map();
  for (const [index, item] of invoice.items.entries()) {
    const amounts = quoteTotals([item]);
    const rate = byRate.get(item.vat_rate) || { ht: 0, vat: 0 };
    rate.ht += amounts.ht;
    rate.vat += amounts.vat;
    byRate.set(item.vat_rate, rate);
    const unitHt = (item.unit_price / 100 / (1 + item.vat_rate / 10000)).toLocaleString('fr-FR', {
      minimumFractionDigits: 2, maximumFractionDigits: 4
    }).replace(/[\u00a0\u202f]/g, ' ');
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#33271f').text(`${index + 1}. ${item.description}`);
    doc.font('Helvetica').fontSize(9).text(
      `Quantité : ${item.quantity}  |  Prix unitaire HT : ${unitHt} €  |  TVA : ${item.vat_rate / 100} %`
    );
    doc.text(`Ligne HT : ${euro(amounts.ht)}  |  TVA : ${euro(amounts.vat)}  |  Ligne TTC : ${euro(amounts.ttc)}`).moveDown(0.7);
  }
  const totals = quoteTotals(invoice.items);
  block('RÉCAPITULATIF', [
    ...[...byRate].map(([rate, amount]) => `TVA ${rate / 100} % : base ${euro(amount.ht)} · TVA ${euro(amount.vat)}`),
    `Total HT : ${euro(totals.ht)}`, `Total TVA : ${euro(totals.vat)}`, `TOTAL À PAYER TTC : ${euro(totals.ttc)}`
  ].join('\n'));
  block('CONDITIONS', [
    invoice.payment_terms,
    `Escompte pour paiement anticipé : ${invoice.discount_terms}`,
    invoice.customer_type === 'business' ? `Pénalités de retard : ${invoice.late_penalties}\nIndemnité forfaitaire pour frais de recouvrement : 40 €.` : '',
    'Option pour le paiement de la taxe d’après les débits.',
    invoice.tax_notes,
    invoice.additional_terms
  ].filter(Boolean).join('\n'));
  const pages = doc.bufferedPageRange();
  for (let index = 0; index < pages.count; index += 1) {
    doc.switchToPage(index);
    doc.page.margins.bottom = 0;
    doc.font('Helvetica').fontSize(8).fillColor('#75685c')
      .text(`Page ${index + 1} / ${pages.count}`, 48, doc.page.height - 30, { width, align: 'right', lineBreak: false });
  }
  doc.end();
  return complete;
}
