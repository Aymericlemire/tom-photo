// Prépare la vue de pilotage à partir des factures, règlements et dépenses.
import { api } from '../services/api.js';
import { escapeText as e } from '../utils/escape-text.js';

const money = (cents) => (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const months = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];
const parisDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export function summarizeFinance(invoices, expenses, year, today) {
  const monthly = months.map((label) => ({ label, invoiced: 0, collected: 0, expenses: 0 }));
  const overdue = [];
  let outstanding = 0;
  let unpaid = 0;
  for (const invoice of invoices) {
    const paid = invoice.payments.reduce((sum, payment) => sum + payment.amount, 0);
    const remaining = invoice.total - paid;
    outstanding += remaining;
    if (remaining > 0) unpaid += 1;
    if (remaining > 0 && invoice.snapshot.due_date < today) overdue.push({ ...invoice, remaining });
    const invoiceDate = invoice.snapshot.issued_on;
    if (invoiceDate.slice(0, 4) === year) monthly[Number(invoiceDate.slice(5, 7)) - 1].invoiced += invoice.total;
    for (const payment of invoice.payments) {
      if (payment.paid_on.slice(0, 4) === year) monthly[Number(payment.paid_on.slice(5, 7)) - 1].collected += payment.amount;
    }
  }
  for (const expense of expenses) {
    if (expense.entry_date.slice(0, 4) === year) monthly[Number(expense.entry_date.slice(5, 7)) - 1].expenses += expense.amount;
  }
  overdue.sort((a, b) => a.snapshot.due_date.localeCompare(b.snapshot.due_date) || a.id - b.id);
  return {
    monthly,
    totals: monthly.reduce((total, month) => ({
      invoiced: total.invoiced + month.invoiced,
      collected: total.collected + month.collected,
      expenses: total.expenses + month.expenses
    }), { invoiced: 0, collected: 0, expenses: 0 }),
    outstanding,
    unpaid,
    overdue
  };
}

function renderFinance(data, year) {
  const { monthly, totals, outstanding, overdue, unpaid } = data;
  const max = Math.max(0, ...monthly.flatMap((month) => [month.invoiced, month.collected, month.expenses]));
  const cards = [
    ['Facturé TTC', totals.invoiced, `Factures émises en ${year}`, '▤'],
    ['Encaissé TTC', totals.collected, `Règlements reçus en ${year}`, '↗'],
    ['Dépenses TTC', totals.expenses, `Dépenses datées de ${year}`, '↙'],
    ['À encaisser TTC', outstanding, `${unpaid} facture(s) avec solde à payer · toutes années`, '◷']
  ];
  return `<div class="finance-kpis">${cards.map(([label, amount, hint, icon], index) => `<article class="finance-kpi ${index === 0 ? 'finance-kpi--featured' : ''}">
    <div class="finance-kpi__top"><span>${e(label)}</span><span class="finance-kpi__icon" aria-hidden="true">${icon}</span></div>
    <strong>${e(money(amount))} <small>€</small></strong><p>${e(hint)}</p></article>`).join('')}</div>
    <div class="finance-content">
      <section class="finance-card finance-chart" aria-labelledby="finance-chart-title">
        <div class="finance-card__heading"><div><span class="finance-eyebrow">ÉVOLUTION MENSUELLE</span><h3 id="finance-chart-title">Votre activité en ${e(year)}</h3>
          <p>Montants TTC enregistrés, par mois.</p></div><span class="finance-badge">${e(year)}</span></div>
        <div class="finance-legend"><span><i class="finance-dot finance-dot--invoiced"></i>Facturé</span><span><i class="finance-dot finance-dot--collected"></i>Encaissé</span><span><i class="finance-dot finance-dot--expenses"></i>Dépenses</span>${max ? `<span>Maximum : ${e(money(max))} €</span>` : ''}</div>
        ${max ? `<div class="finance-chart__scroll"><div class="finance-chart__plot" aria-hidden="true">${monthly.map((month) =>
          `<div class="finance-chart__month"><div class="finance-chart__bars">${['invoiced', 'collected', 'expenses'].map((key) =>
            `<span class="finance-bar finance-bar--${key}" style="height:${(month[key] / max * 100).toFixed(3)}%" title="${e(money(month[key]))} €"></span>`).join('')}</div><span>${e(month.label)}</span></div>`).join('')}</div></div>`
          : '<p class="finance-empty">Aucune activité enregistrée pour cette année. Vos montants apparaîtront ici.</p>'}
        <details class="finance-table"><summary>Voir les montants mensuels</summary><div class="finance-table__scroll"><table>
          <thead><tr><th>Mois</th><th>Facturé TTC</th><th>Encaissé TTC</th><th>Dépenses TTC</th></tr></thead>
          <tbody>${monthly.map((month) => `<tr><th scope="row">${e(month.label)}</th><td>${e(money(month.invoiced))} €</td><td>${e(money(month.collected))} €</td><td>${e(money(month.expenses))} €</td></tr>`).join('')}</tbody></table></div></details>
      </section>
      <section class="finance-card finance-overdue" aria-labelledby="finance-overdue-title">
        <div class="finance-card__heading"><div><span class="finance-eyebrow">À SUIVRE</span><h3 id="finance-overdue-title">Factures en retard</h3>
          <p>Toutes les années · solde actuel</p></div><span class="finance-overdue__count">${overdue.length}</span></div>
        ${overdue.length ? `<div class="finance-overdue__list">${overdue.slice(0, 5).map((invoice) => `<article>
          <div><strong>${e(invoice.client_name)}</strong><small>${e(invoice.number)} · Échéance ${e(invoice.snapshot.due_date)}</small></div>
          <b>${e(money(invoice.remaining))} €</b></article>`).join('')}</div>
          ${overdue.length > 5 ? `<p>${overdue.length - 5} autre(s) facture(s) en retard.</p>` : ''}`
          : '<p class="finance-empty">Aucune facture en retard. Tout est à jour.</p>'}
        <button type="button" class="finance-link" data-open-section="invoices">Voir toutes les factures →</button>
      </section>
    </div>
    <p class="finance-note">Facturé : date d’émission · Encaissé : date du règlement · Dépenses : date de la dépense, payée ou non. Les devis et autres écritures ne sont pas inclus. Ce tableau est un suivi interne, pas une déclaration de TVA ni un résultat comptable.</p>`;
}

export function createFinanceDashboard(container) {
  let year = parisDate().slice(0, 4);
  let busy = false;
  container.innerHTML = `<div class="finance-toolbar"><div><span class="finance-eyebrow">VUE D’ENSEMBLE</span><h3>Pilotage financier</h3><p>Vos chiffres essentiels, au même endroit.</p></div>
    <form class="finance-year"><label>Année <input name="year" type="number" min="1000" max="9999" required value="${year}"></label>
      <button type="submit">Actualiser</button></form></div>
    <div id="finance-results" aria-live="polite"></div>`;
  const form = container.querySelector('.finance-year');
  const results = container.querySelector('#finance-results');

  async function load(requestedYear = year) {
    if (busy) return;
    busy = true;
    form.querySelector('button').disabled = true;
    results.innerHTML = '<p class="finance-loading">Chargement des données…</p>';
    try {
      const [invoices, expenses] = await Promise.all([
        api('/api/admin/invoices'), api(`/api/admin/accounting/entries?year=${requestedYear}&type=expense`)
      ]);
      year = requestedYear;
      form.elements.year.value = year;
      results.innerHTML = renderFinance(summarizeFinance(invoices.items, expenses.entries, year, parisDate()), year);
    } catch (error) {
      results.innerHTML = `<p class="finance-error" role="alert">Impossible de charger le tableau de bord : ${e(error.message)}. Utilisez « Actualiser » pour réessayer.</p>`;
    } finally {
      busy = false;
      form.querySelector('button').disabled = false;
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const requestedYear = form.elements.year.value.trim();
    if (!/^\d{4}$/.test(requestedYear) || Number(requestedYear) < 1000) {
      results.innerHTML = '<p class="finance-error" role="alert">Choisissez une année à quatre chiffres.</p>';
      return;
    }
    load(requestedYear);
  });
  return {
    load,
    isBusy: () => busy,
    clear() {
      year = parisDate().slice(0, 4);
      form.elements.year.value = year;
      results.replaceChildren();
    }
  };
}
