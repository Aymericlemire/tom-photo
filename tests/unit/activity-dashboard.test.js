import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeActivity } from '../../public/js/admin/activity-dashboard.js';

test('distingue rendez-vous à venir, séances réalisées et devis envoyés', () => {
  const appointments = [
    { id: 1, date: '2026-03-10', time: '10:00', status: 'pending', service: 'Portrait' },
    { id: 2, date: '2026-03-10', time: '09:00', status: 'confirmed', service: 'Portrait' },
    { id: 3, date: '2026-04-02', time: '14:00', status: 'completed', service: 'Mariage' },
    { id: 4, date: '2026-04-01', time: '12:00', status: 'cancelled', service: 'Portrait' },
    { id: 5, date: '2027-01-02', time: '09:00', status: 'confirmed', service: '' }
  ];
  const data = summarizeActivity([], appointments, [
    { status: 'sent' }, { status: 'accepted' }, { status: 'draft' }
  ], '2026-03-10T09:30', Date.parse('2026-03-10T08:30:00Z'));
  assert.equal(data.totalContacts, 0);
  assert.equal(data.pendingAppointments, 1);
  assert.equal(data.completedAppointments, 1);
  assert.equal(data.pendingQuotes, 1);
  assert.deepEqual(data.upcoming.map((item) => item.id), [1, 5]);
  assert.equal(data.monthly[2].count, 2);
  assert.equal(data.monthly[3].count, 1);
  assert.deepEqual(data.services, [['Portrait', 2], ['Mariage', 1]]);
});

test('historique récent limité aux événements connus et déjà survenus', () => {
  const contacts = [{
    name: 'Client',
    history: [
      { kind: 'inquiry', title: 'Demande', happened_at: '2026-03-10T08:00:00Z' },
      { kind: 'quote', title: 'Devis futur', happened_at: '2026-03-10T09:00:00Z' },
      { kind: 'appointment', title: 'Séance', happened_at: '2026-03-09T08:00:00Z' }
    ],
    activities: [{ kind: 'note', title: 'Préférences', created_at: '2026-03-10T08:15:00Z' }]
  }];
  const data = summarizeActivity(contacts, [], [], '2026-03-10T09:30', Date.parse('2026-03-10T08:30:00Z'));
  assert.equal(data.totalContacts, 1);
  assert.deepEqual(data.events.map((event) => event.title), ['Note · Préférences', 'Demande']);
  assert.equal(data.monthly.length, 12);
});
