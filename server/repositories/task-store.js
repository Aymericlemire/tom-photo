/**
 * task-store.js
 * ───────────────────────────────────────────────────────────────────────────
 * Gère le stockage des TÂCHES ET RAPPELS pour l'administrateur.
 * Les tâches peuvent être associées à :
 * - Un client (CRM)
 * - Une réservation (appointment)
 * - Une devis/facture
 * - Aucun lien (tâche générale)
 *
 * Statuts :
 *   - pending : à faire
 *   - in_progress : en cours
 *   - done : terminée
 *   - cancelled : annulée
 *
 * Priorités :
 *   - low : basse
 *   - normal : normale
 *   - high : haute
 *   - urgent : urgente
 * ───────────────────────────────────────────────────────────────────────────
 */
export function initializeTaskStore(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'done', 'cancelled')),
      due_date TEXT,
      client_id INTEGER,
      appointment_id INTEGER,
      quote_id INTEGER,
      invoice_id INTEGER,
      assigned_to TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      completed_at TEXT,
      FOREIGN KEY (client_id) REFERENCES crm_contacts (id),
      FOREIGN KEY (appointment_id) REFERENCES appointments (id),
      FOREIGN KEY (quote_id) REFERENCES quotes (id),
      FOREIGN KEY (invoice_id) REFERENCES invoices (id)
    );
    CREATE INDEX IF NOT EXISTS tasks_status ON tasks (status);
    CREATE INDEX IF NOT EXISTS tasks_priority ON tasks (priority);
    CREATE INDEX IF NOT EXISTS tasks_due_date ON tasks (due_date);
    CREATE INDEX IF NOT EXISTS tasks_client_id ON tasks (client_id);
    CREATE INDEX IF NOT EXISTS tasks_appointment_id ON tasks (appointment_id);
    CREATE INDEX IF NOT EXISTS tasks_created_at ON tasks (created_at DESC);
  `);

  // Préparation des requêtes SQL
  const insert = database.prepare(`
    INSERT INTO tasks (title, description, priority, status, due_date, client_id, appointment_id, quote_id, invoice_id, assigned_to, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const update = database.prepare(`
    UPDATE tasks
    SET title = ?, description = ?, priority = ?, status = ?, due_date = ?, client_id = ?, appointment_id = ?, quote_id = ?, invoice_id = ?, assigned_to = ?, notes = ?, updated_at = ?
    WHERE id = ?
  `);

  const updateStatus = database.prepare(`
    UPDATE tasks SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?
  `);

  const remove = database.prepare('DELETE FROM tasks WHERE id = ?');

  const selectColumns = 'id, title, description, priority, status, due_date, client_id, appointment_id, quote_id, invoice_id, assigned_to, notes, created_at, updated_at, completed_at';

  const selectAll = database.prepare(`SELECT ${selectColumns} FROM tasks ORDER BY priority DESC, due_date ASC, created_at DESC`);

  const selectById = database.prepare(`SELECT ${selectColumns} FROM tasks WHERE id = ?`);

  const selectByClient = database.prepare(`SELECT ${selectColumns} FROM tasks WHERE client_id = ? ORDER BY priority DESC, due_date ASC`);

  const selectByAppointment = database.prepare(`SELECT ${selectColumns} FROM tasks WHERE appointment_id = ? ORDER BY priority DESC, due_date ASC`);

  const selectByQuote = database.prepare(`SELECT ${selectColumns} FROM tasks WHERE quote_id = ? ORDER BY priority DESC, due_date ASC`);

  const selectByInvoice = database.prepare(`SELECT ${selectColumns} FROM tasks WHERE invoice_id = ? ORDER BY priority DESC, due_date ASC`);

  const selectByStatus = database.prepare(`SELECT ${selectColumns} FROM tasks WHERE status = ? ORDER BY priority DESC, due_date ASC, created_at DESC`);

  const selectPending = database.prepare(`
    SELECT ${selectColumns} FROM tasks
    WHERE status IN ('pending', 'in_progress')
    ORDER BY
      CASE WHEN due_date < date('now') THEN 0 ELSE 1 END,
      priority DESC,
      due_date ASC,
      created_at DESC
  `);

  const selectDue = database.prepare(`
    SELECT ${selectColumns} FROM tasks
    WHERE status IN ('pending', 'in_progress')
    AND due_date IS NOT NULL
    AND due_date <= date('now', '+3 days')
    ORDER BY due_date ASC, priority DESC
  `);

  const selectOverdue = database.prepare(`
    SELECT ${selectColumns} FROM tasks
    WHERE status IN ('pending', 'in_progress')
    AND due_date < date('now')
    ORDER BY due_date ASC
  `);

  return {
    // ─────────────────────────────────────────────────────────────────────
    // Insertion d'une nouvelle tâche
    // ─────────────────────────────────────────────────────────────────────
    create(task) {
      const now = new Date().toISOString();
      const result = insert.run(
        task.title,
        task.description || null,
        task.priority || 'normal',
        task.status || 'pending',
        task.due_date || null,
        task.client_id || null,
        task.appointment_id || null,
        task.quote_id || null,
        task.invoice_id || null,
        task.assigned_to || null,
        task.notes || null,
        now,
        now
      );
      return { id: result.lastInsertRowid, ...task, created_at: now, updated_at: now, completed_at: null };
    },

    // ─────────────────────────────────────────────────────────────────────
    // Mise à jour d'une tâche existante
    // ─────────────────────────────────────────────────────────────────────
    updateTask(id, task) {
      const now = new Date().toISOString();
      update.run(
        task.title,
        task.description || null,
        task.priority || 'normal',
        task.status || 'pending',
        task.due_date || null,
        task.client_id || null,
        task.appointment_id || null,
        task.quote_id || null,
        task.invoice_id || null,
        task.assigned_to || null,
        task.notes || null,
        now,
        id
      );
      return this.getById(id);
    },

    // ─────────────────────────────────────────────────────────────────────
    // Mise à jour du statut d'une tâche
    // ─────────────────────────────────────────────────────────────────────
    updateStatus(id, status) {
      const now = new Date().toISOString();
      const completedAt = status === 'done' ? now : null;
      updateStatus.run(status, completedAt, now, id);
      return this.getById(id);
    },

    // ─────────────────────────────────────────────────────────────────────
    // Suppression d'une tâche
    // ─────────────────────────────────────────────────────────────────────
    delete(id) {
      remove.run(id);
    },

    // ─────────────────────────────────────────────────────────────────────
    // Récupération des tâches
    // ─────────────────────────────────────────────────────────────────────
    getAll() {
      return selectAll.all();
    },

    getById(id) {
      return selectById.get(id) || null;
    },

    getByClient(clientId) {
      return selectByClient.all(clientId);
    },

    getByAppointment(appointmentId) {
      return selectByAppointment.all(appointmentId);
    },

    getByQuote(quoteId) {
      return selectByQuote.all(quoteId);
    },

    getByInvoice(invoiceId) {
      return selectByInvoice.all(invoiceId);
    },

    getByStatus(status) {
      return selectByStatus.all(status);
    },

    getPending() {
      return selectPending.all();
    },

    getDue() {
      return selectDue.all();
    },

    getOverdue() {
      return selectOverdue.all();
    },
  };
}
