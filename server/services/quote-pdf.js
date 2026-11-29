// Construit le devis PDF et calcule les montants à partir des prix TTC.
import PDFDocument from 'pdfkit';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { PUBLIC_DIRECTORY } from '../config/paths.js';
import { quoteIssuerSchema } from '../validators/schema.js';
import { quoteTotals } from '../utils/quote-totals.js';
export { quoteTotals } from '../utils/quote-totals.js';

function invalidQuote(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function euro(cents) {
  const amount = (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${amount.replace(/[\u00a0\u202f]/g, ' ')} €`;
}

export async function createQuotePdf(quote) {
  const issuer = quoteIssuerSchema.safeParse(quote.issuer);
  if (!issuer.success || !quote.client_address?.trim() || !z.iso.date().safeParse(quote.valid_until).success || !quote.payment_terms?.trim()) {
    throw invalidQuote('Complétez les coordonnées professionnelles, l’adresse du client, la validité et les conditions de paiement avant de générer le PDF.');
  }
  const totals = quoteTotals(quote.items);
  const logo = await readFile(resolve(PUBLIC_DIRECTORY, 'images', 'logo-header.png'));
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 130, bottom: 65, left: 48, right: 48 },
    bufferPages: true,
    info: { Title: `Devis ${quote.number}` }
  });
  const chunks = [];
  const complete = new Promise((resolve, reject) => {
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  const logoImage = doc.openImage(logo);
  const left = 48;
  const width = doc.page.width - 96;
  const ink = '#33271f';
  const muted = '#75685c';
  const accent = '#9b7855';

  function header() {
    doc.save().rect(0, 0, doc.page.width, 106).fill('#302117');
    doc.image(logoImage, left, 20, { fit: [154, 57], align: 'left', valign: 'center' });
    doc.font('Helvetica-Bold').fontSize(22).fillColor('#ffffff')
      .text('DEVIS', 285, 23, { width: width - 237, align: 'right', lineBreak: false });
    doc.font('Helvetica').fontSize(10).fillColor('#e5d6c6')
      .text(quote.number, 285, 55, { width: width - 237, align: 'right', lineBreak: false });
    doc.restore();
    doc.font('Helvetica').fontSize(9).fillColor(ink);
    doc.x = left;
    doc.y = 130;
  }

  function ensureSpace(height) {
    if (doc.y + height > doc.page.height - doc.page.margins.bottom) doc.addPage();
  }

  function tableHeader() {
    ensureSpace(32);
    const y = doc.y;
    doc.roundedRect(left, y, width, 28, 4).fill('#eee7df');
    doc.fillColor(ink).font('Helvetica-Bold').fontSize(8);
    doc.text('PRESTATION', left + 10, y + 10, { width: 177, lineBreak: false });
    doc.text('QTÉ', left + 197, y + 10, { width: 35, align: 'right', lineBreak: false });
    doc.text('UNITÉ TTC', left + 239, y + 10, { width: 73, align: 'right', lineBreak: false });
    doc.text('TVA', left + 318, y + 10, { width: 45, align: 'right', lineBreak: false });
    doc.text('TOTAL TTC', left + 370, y + 10, { width: width - 380, align: 'right', lineBreak: false });
    doc.y = y + 28;
    doc.font('Helvetica').fontSize(9).fillColor(ink);
  }

  header();
  doc.on('pageAdded', header);

  const issuerText = [issuer.data.name, issuer.data.address, `Immatriculation : ${issuer.data.registration}`, `TVA : ${issuer.data.vat_number}`].join('\n');
  const clientText = [quote.client_name, quote.client_address, quote.client_email, quote.client_phone].filter(Boolean).join('\n');
  const columnWidth = (width - 30) / 2;
  doc.font('Helvetica').fontSize(9);
  const detailsHeight = Math.max(
    doc.heightOfString(issuerText, { width: columnWidth }),
    doc.heightOfString(clientText, { width: columnWidth })
  );
  const pageContentHeight = doc.page.height - doc.page.margins.top - doc.page.margins.bottom;
  let y;
  if (detailsHeight + 50 <= pageContentHeight) {
    ensureSpace(detailsHeight + 50);
    y = doc.y;
    doc.font('Helvetica-Bold').fontSize(8).fillColor(accent)
      .text('ÉMETTEUR', left, y, { width: columnWidth, lineBreak: false })
      .text('DESTINATAIRE', left + columnWidth + 30, y, { width: columnWidth, lineBreak: false });
    y += 17;
    doc.font('Helvetica').fontSize(9).fillColor(ink)
      .text(issuerText, left, y, { width: columnWidth })
      .text(clientText, left + columnWidth + 30, y, { width: columnWidth });
    doc.y = y + detailsHeight + 20;
  } else {
    for (const [label, text] of [['ÉMETTEUR', issuerText], ['DESTINATAIRE', clientText]]) {
      ensureSpace(40);
      doc.font('Helvetica-Bold').fontSize(8).fillColor(accent).text(label, left, doc.y, { width });
      doc.moveDown(0.5).font('Helvetica').fontSize(9).fillColor(ink).text(text, left, doc.y, { width });
      doc.moveDown();
    }
  }

  ensureSpace(70);
  y = doc.y;
  doc.font('Helvetica-Bold').fontSize(8).fillColor(accent)
    .text('DATE DU DEVIS', left, y, { lineBreak: false })
    .text('VALABLE JUSQU’AU', left + columnWidth + 30, y, { lineBreak: false });
  doc.font('Helvetica').fontSize(10).fillColor(ink)
    .text(quote.created_at.slice(0, 10), left, y + 16, { lineBreak: false })
    .text(quote.valid_until, left + columnWidth + 30, y + 16, { lineBreak: false });
  doc.y = y + 47;
  if (quote.service) {
    doc.font('Helvetica-Bold').fontSize(10).text(`Prestation : ${quote.service}`, left, doc.y, { width });
    doc.moveDown(0.7);
  }
  tableHeader();

  for (const [index, item] of quote.items.entries()) {
    const amounts = quoteTotals([item]);
    doc.font('Helvetica').fontSize(9);
    const descriptionHeight = doc.heightOfString(item.description, { width: 177 });
    const rowHeight = Math.max(43, descriptionHeight + 24);
    if (rowHeight > pageContentHeight - 28) {
      ensureSpace(50);
      doc.font('Helvetica').fontSize(9).fillColor(ink).text(item.description, left + 10, doc.y + 8, { width: width - 20 });
      ensureSpace(45);
      doc.text(`Quantité : ${item.quantity} · Unité TTC : ${euro(item.unit_price)} · TVA : ${item.vat_rate / 100} % · Total TTC : ${euro(amounts.ttc)}`, left + 10, doc.y + 5, { width: width - 20 });
      doc.fontSize(8).fillColor(muted).text(`HT : ${euro(amounts.ht)} · TVA : ${euro(amounts.vat)}`, left + 10, doc.y + 3, { width: width - 20 });
      doc.moveDown();
      if (index < quote.items.length - 1) tableHeader();
      continue;
    }
    if (doc.y + rowHeight > doc.page.height - doc.page.margins.bottom) {
      doc.addPage();
      tableHeader();
    }
    y = doc.y;
    doc.font('Helvetica').fontSize(9).fillColor(ink)
      .text(item.description, left + 10, y + 8, { width: 177 })
      .text(String(item.quantity), left + 197, y + 8, { width: 35, align: 'right', lineBreak: false })
      .text(euro(item.unit_price), left + 239, y + 8, { width: 73, align: 'right', lineBreak: false })
      .text(`${item.vat_rate / 100} %`, left + 318, y + 8, { width: 45, align: 'right', lineBreak: false })
      .text(euro(amounts.ttc), left + 370, y + 8, { width: width - 380, align: 'right', lineBreak: false });
    doc.fontSize(8).fillColor(muted)
      .text(`HT : ${euro(amounts.ht)} · TVA : ${euro(amounts.vat)}`, left + 10, y + 10 + descriptionHeight, { width: width - 20, lineBreak: false });
    doc.moveTo(left, y + rowHeight).lineTo(left + width, y + rowHeight).lineWidth(0.5).strokeColor('#e5ddd4').stroke();
    doc.y = y + rowHeight;
  }

  ensureSpace(115);
  y = doc.y + 16;
  doc.font('Helvetica').fontSize(10).fillColor(ink)
    .text(`Total HT : ${euro(totals.ht)}`, left, y, { width, align: 'right', lineBreak: false })
    .text(`Total TVA : ${euro(totals.vat)}`, left, y + 20, { width, align: 'right', lineBreak: false });
  doc.roundedRect(left + width - 215, y + 38, 215, 34, 4).fill('#302117');
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#ffffff')
    .text(`Total TTC : ${euro(totals.ttc)}`, left + width - 205, y + 49, { width: 195, align: 'right', lineBreak: false });
  doc.y = y + 96;
  ensureSpace(45);
  doc.font('Helvetica-Bold').fontSize(9).fillColor(accent).text('CONDITIONS DE PAIEMENT', left, doc.y, { width });
  doc.moveDown(0.35).font('Helvetica').fontSize(9).fillColor(ink).text(quote.payment_terms, left, doc.y, { width });
  if (quote.notes) {
    doc.moveDown();
    ensureSpace(45);
    doc.font('Helvetica-Bold').fontSize(9).fillColor(accent).text('NOTES ET CONDITIONS', left, doc.y, { width });
    doc.moveDown(0.35).font('Helvetica').fontSize(9).fillColor(ink).text(quote.notes, left, doc.y, { width });
  }

  const pages = doc.bufferedPageRange();
  for (let index = 0; index < pages.count; index += 1) {
    doc.switchToPage(index);
    const bottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const footerY = doc.page.height - 42;
    doc.moveTo(left, footerY - 9).lineTo(left + width, footerY - 9).lineWidth(0.5).strokeColor('#e5ddd4').stroke();
    doc.font('Helvetica').fontSize(8).fillColor(muted)
      .text(issuer.data.name, left, footerY, { width: width - 70, lineBreak: false })
      .text(`Page ${index + 1} / ${pages.count}`, left + width - 70, footerY, { width: 70, align: 'right', lineBreak: false });
    doc.page.margins.bottom = bottomMargin;
  }
  doc.end();
  return complete;
}
