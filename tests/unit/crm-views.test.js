// Verifie le rendu et l'echappement des vues du CRM.
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderContactDetail, renderPipeline } from '../../public/js/admin/crm-views.js';

test('CRM escapes client information and includes the activity history', () => {
  const contact = {
    id: 1, name: '<img src=x onerror=alert(1)>', email: 'test@example.invalid',
    phone: '', company: '', stage: 'lead', notes: '<script>danger</script>',
    history: [{ kind: 'inquiry', title: '<script>demande</script>', details: '', happened_at: '2026-01-01', amount: null }],
    activities: [{ id: 2, kind: 'task', title: '<script>relance</script>', details: '', due_date: '2026-01-02', created_at: '2026-01-01', completed_at: null }]
  };
  for (const html of [renderContactDetail(contact), renderPipeline([contact])]) {
    assert.doesNotMatch(html, /<script>|<img src=x/);
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  }
  const detail = renderContactDetail(contact);
  assert.match(detail, /&lt;script&gt;demande&lt;\/script&gt;/);
  assert.match(detail, /&lt;script&gt;relance&lt;\/script&gt;/);
});

test('CRM displays recorded reminders in the client history', () => {
  const contact = {
    id: 1, name: 'Client', email: 'client@example.invalid',
    phone: '', company: '', stage: 'lead', notes: '', activities: [],
    history: [{
      kind: 'reminder', title: 'Rappel envoyé au client',
      details: 'Demande reçue · Portrait', happened_at: '2026-11-29T12:00:00Z', amount: null
    }]
  };
  const html = renderContactDetail(contact);
  assert.match(html, /Rappel envoyé au client/);
  assert.match(html, /Demande reçue · Portrait/);
  assert.match(html, /E-mail/);
});
