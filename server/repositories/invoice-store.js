// Conserve les factures émises, leur PDF figé et leurs règlements.
export function initializeInvoiceStore(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sequence INTEGER NOT NULL UNIQUE,
      number TEXT NOT NULL UNIQUE,
      quote_id INTEGER NOT NULL UNIQUE,
      issued_at TEXT NOT NULL,
      client_name TEXT NOT NULL,
      total INTEGER NOT NULL CHECK (total >= 0),
      snapshot TEXT NOT NULL,
      pdf BLOB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS invoice_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id),
      amount INTEGER NOT NULL CHECK (amount > 0),
      paid_on TEXT NOT NULL,
      method TEXT NOT NULL,
      created_at TEXT NOT NULL,
      client_token TEXT
    );
    CREATE INDEX IF NOT EXISTS invoice_payments_invoice_id ON invoice_payments(invoice_id);
  `);
  const paymentColumns = new Set(database.prepare('PRAGMA table_info(invoice_payments)').all().map((column) => column.name));
  if (!paymentColumns.has('client_token')) database.exec('ALTER TABLE invoice_payments ADD COLUMN client_token TEXT');
  database.exec('CREATE UNIQUE INDEX IF NOT EXISTS invoice_payments_token ON invoice_payments(client_token)');

  const nextSequence = () => database.prepare('SELECT COALESCE(MAX(sequence), 0) + 1 AS next FROM invoices').get().next;
  const get = (id) => {
    const row = database.prepare('SELECT id, sequence, number, quote_id, issued_at, client_name, total, snapshot FROM invoices WHERE id = ?').get(id);
    if (!row) return null;
    return {
      ...row,
      snapshot: JSON.parse(row.snapshot),
      payments: database.prepare('SELECT id, amount, paid_on, method, created_at FROM invoice_payments WHERE invoice_id = ? ORDER BY paid_on, id').all(id)
    };
  };
  const issue = database.transaction((expectedSequence, quoteId, snapshot, pdf) => {
    if (nextSequence() !== expectedSequence) {
      const error = new Error('Une autre facture vient d’être créée. Réessayez.');
      error.status = 409;
      throw error;
    }
    if (database.prepare('SELECT 1 FROM invoices WHERE quote_id = ?').get(quoteId)) {
      const error = new Error('Une facture existe déjà pour ce devis.');
      error.status = 409;
      throw error;
    }
    const quote = database.prepare('SELECT status, updated_at, client_name, client_email, client_address, payment_terms, items, issuer FROM quotes WHERE id = ?').get(quoteId);
    if (!quote || quote.status !== 'accepted' || quote.updated_at !== snapshot.quote_updated_at ||
        quote.client_name !== snapshot.client_name || quote.client_email !== snapshot.client_email ||
        quote.client_address !== snapshot.client_address || quote.payment_terms !== snapshot.payment_terms ||
        quote.items !== JSON.stringify(snapshot.items) || quote.issuer !== JSON.stringify(snapshot.issuer)) {
      const error = new Error('Le devis a changé. Actualisez la page avant de facturer.');
      error.status = 409;
      throw error;
    }
    const row = database.prepare(`
      INSERT INTO invoices (sequence, number, quote_id, issued_at, client_name, total, snapshot, pdf)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(expectedSequence, snapshot.number, quoteId, snapshot.issued_at, snapshot.client_name,
      snapshot.total, JSON.stringify(snapshot), pdf);
    return get(Number(row.lastInsertRowid));
  });
  const recordPayment = database.transaction((id, payment) => {
    const invoice = get(id);
    if (!invoice) return null;
    const previous = database.prepare('SELECT invoice_id, amount, paid_on, method FROM invoice_payments WHERE client_token = ?').get(payment.client_token);
    if (previous) {
      if (previous.invoice_id !== id || previous.amount !== payment.amount || previous.paid_on !== payment.paid_on || previous.method !== payment.method) {
        const error = new Error('Cet identifiant de règlement a déjà été utilisé avec d’autres informations.');
        error.status = 409;
        throw error;
      }
      return invoice;
    }
    const paid = invoice.payments.reduce((sum, item) => sum + item.amount, 0);
    if (payment.amount > invoice.total - paid) {
      const error = new Error('Le règlement dépasse le montant restant à payer.');
      error.status = 400;
      throw error;
    }
    database.prepare('INSERT INTO invoice_payments (invoice_id, amount, paid_on, method, created_at, client_token) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, payment.amount, payment.paid_on, payment.method, new Date().toISOString(), payment.client_token);
    return get(id);
  });
  return {
    nextSequence,
    get,
    list: () => database.prepare('SELECT id FROM invoices ORDER BY sequence DESC').all().map(({ id }) => get(id)),
    getPdf: (id) => database.prepare('SELECT pdf FROM invoices WHERE id = ?').get(id)?.pdf ?? null,
    issue,
    recordPayment
  };
}
