// Vérifie les périodes et le calcul des indicateurs de pilotage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeFinance } from '../../public/js/admin/finance-dashboard.js';

test('distingue facturation, encaissements et dépenses selon leur propre date', () => {
  const invoices = [
    { id: 1, total: 12000, snapshot: { issued_on: '2025-12-01', due_date: '2026-01-15' },
      payments: [{ amount: 5000, paid_on: '2025-12-15' }, { amount: 3000, paid_on: '2026-02-01' }] },
    { id: 2, total: 20000, snapshot: { issued_on: '2026-03-01', due_date: '2026-04-10' },
      payments: [{ amount: 10000, paid_on: '2026-03-15' }] },
    { id: 3, total: 3000, snapshot: { issued_on: '2026-04-01', due_date: '2026-04-11' }, payments: [] }
  ];
  const expenses = [
    { amount: 2400, entry_date: '2026-03-03', payment_date: '' },
    { amount: 900, entry_date: '2025-12-25', payment_date: '2026-03-05' }
  ];
  const result = summarizeFinance(invoices, expenses, '2026', '2026-04-11');
  assert.deepEqual(result.totals, { invoiced: 23000, collected: 13000, expenses: 2400 });
  assert.equal(result.monthly[1].collected, 3000);
  assert.deepEqual(result.monthly[2], { label: 'Mar', invoiced: 20000, collected: 10000, expenses: 2400 });
  assert.equal(result.outstanding, 17000);
  assert.equal(result.unpaid, 3);
  assert.deepEqual(result.overdue.map((invoice) => [invoice.id, invoice.remaining]), [[1, 4000], [2, 10000]]);
});

test('les factures soldées ne sont pas en retard et les séries vides restent à zéro', () => {
  const result = summarizeFinance([
    { id: 1, total: 1000, snapshot: { issued_on: '2024-01-01', due_date: '2024-02-01' },
      payments: [{ amount: 1000, paid_on: '2024-01-15' }] }
  ], [], '2026', '2026-04-11');
  assert.equal(result.outstanding, 0);
  assert.equal(result.unpaid, 0);
  assert.deepEqual(result.overdue, []);
  assert.deepEqual(result.totals, { invoiced: 0, collected: 0, expenses: 0 });
  assert.equal(result.monthly.length, 12);
});
