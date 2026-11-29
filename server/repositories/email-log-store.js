// email-log-store.js
// Enregistre l'historique de tous les emails envoyés (factures, devis, confirmations, etc.)

export function initializeEmailLogStore(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS email_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      recipient_email TEXT NOT NULL,
      recipient_name TEXT,
      subject TEXT NOT NULL,
      sent_at TEXT NOT NULL,
      success INTEGER DEFAULT 1,
      error_message TEXT,
      reference_type TEXT,
      reference_id INTEGER,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS email_logs_sent_at ON email_logs (sent_at DESC);
    CREATE INDEX IF NOT EXISTS email_logs_type ON email_logs (type);
    CREATE INDEX IF NOT EXISTS email_logs_success ON email_logs (success);
  `);

  return {
    // Enregistre un email envoyé avec succès
    log(type, recipient, subject, referenceType, referenceId) {
      const now = new Date().toISOString();
      return database.prepare(`
        INSERT INTO email_logs (type, recipient_email, recipient_name, subject, sent_at, success, reference_type, reference_id, created_at)
        VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)
      `).run(type, recipient.email, recipient.name || '', subject, now, referenceType, referenceId || null, now).lastInsertRowid;
    },

    // Enregistre une erreur d'envoi
    logError(type, recipient, subject, errorMessage, referenceType, referenceId) {
      const now = new Date().toISOString();
      return database.prepare(`
        INSERT INTO email_logs (type, recipient_email, recipient_name, subject, sent_at, success, error_message, reference_type, reference_id, created_at)
        VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
      `).run(type, recipient.email, recipient.name || '', subject, now, errorMessage, referenceType, referenceId || null, now).lastInsertRowid;
    },

    // Récupère l'historique des emails (avec pagination optionnelle)
    list(filters = {}) {
      let query = 'SELECT * FROM email_logs WHERE 1=1';
      const params = [];

      if (filters.type) {
        query += ' AND type = ?';
        params.push(filters.type);
      }
      if (filters.success !== undefined) {
        query += ' AND success = ?';
        params.push(filters.success ? 1 : 0);
      }
      if (filters.from) {
        query += ' AND sent_at >= ?';
        params.push(filters.from);
      }
      if (filters.to) {
        query += ' AND sent_at <= ?';
        params.push(filters.to);
      }

      query += ' ORDER BY sent_at DESC LIMIT 500';

      return database.prepare(query).all(...params);
    },

    // Récupère les emails d'un client
    getByEmail(email) {
      return database.prepare('SELECT * FROM email_logs WHERE recipient_email = ? ORDER BY sent_at DESC').all(email);
    },

    // Statistiques
    stats() {
      const rows = database.prepare(`
        SELECT 
          COUNT(*) as total,
          SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as sent,
          SUM(CASE WHEN success = 0 THEN 1 ELSE 0 END) as failed,
          COUNT(DISTINCT type) as types
        FROM email_logs
      `).get();
      return rows || { total: 0, sent: 0, failed: 0, types: 0 };
    }
  };
}
