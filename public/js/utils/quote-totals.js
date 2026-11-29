// Calcule les totaux d'un devis à partir des prix TTC et des taux par ligne.
export function quoteTotalsAreAvailable(items) {
  return Array.isArray(items) && items.length > 0 && items.every((item) =>
    item && Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 1000 &&
    Number.isInteger(item.unit_price) && item.unit_price >= 0 && item.unit_price <= 100_000_000 &&
    Number.isInteger(item.vat_rate) && item.vat_rate >= 0 && item.vat_rate <= 10000
  );
}

export function quoteTotals(items) {
  if (!Array.isArray(items) || items.length === 0) {
    const error = new Error('Ajoutez au moins une ligne au devis.');
    error.status = 400;
    throw error;
  }
  if (!quoteTotalsAreAvailable(items)) {
    const error = new Error('Vérifiez les quantités, les prix et les taux de TVA de chaque ligne.');
    error.status = 400;
    throw error;
  }
  return items.reduce((total, item) => {
    const ttc = item.quantity * item.unit_price;
    const ht = Math.round(ttc * 10000 / (10000 + item.vat_rate));
    return { ht: total.ht + ht, vat: total.vat + ttc - ht, ttc: total.ttc + ttc };
  }, { ht: 0, vat: 0, ttc: 0 });
}
