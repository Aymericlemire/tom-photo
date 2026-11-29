// Conserve les prestations réutilisables sans modifier les devis existants.
export function initializeQuoteCatalogStore(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS quote_catalog (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      description TEXT NOT NULL,
      unit_price INTEGER NOT NULL,
      vat_rate INTEGER NOT NULL
    )
  `);
  return {
    list() {
      return database.prepare('SELECT id, description, unit_price, vat_rate FROM quote_catalog ORDER BY description COLLATE NOCASE, id').all();
    },
    get(id) {
      return database.prepare('SELECT id, description, unit_price, vat_rate FROM quote_catalog WHERE id = ?').get(id) ?? null;
    },
    create(item) {
      const result = database.prepare('INSERT INTO quote_catalog (description, unit_price, vat_rate) VALUES (?, ?, ?)')
        .run(item.description, item.unit_price, item.vat_rate);
      return this.get(Number(result.lastInsertRowid));
    },
    update(id, item) {
      const result = database.prepare('UPDATE quote_catalog SET description = ?, unit_price = ?, vat_rate = ? WHERE id = ?')
        .run(item.description, item.unit_price, item.vat_rate, id);
      return result.changes ? this.get(id) : null;
    },
    delete(id) {
      return database.prepare('DELETE FROM quote_catalog WHERE id = ?').run(id).changes > 0;
    }
  };
}
