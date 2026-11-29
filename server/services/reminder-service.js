// Envoie les rappels quotidiens pour les rendez-vous a venir.
import { listConfirmedContactRequestsForDate, markContactRequestReminderSent } from '../database.js';
import { emailIsConfigured, sendReminderEmail } from './email.js';
import { toDateInputValue } from '../utils/date.js';

export async function runDailyReminders(env = process.env) {
  if (!emailIsConfigured(env)) return { sent: 0, skipped: 0 };
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const date = toDateInputValue(tomorrow);
  const due = listConfirmedContactRequestsForDate(date);
  let sent = 0;
  let skipped = 0;
  for (const inquiry of due) {
    if (!inquiry.data?.email) {
      skipped += 1;
      continue;
    }
    try {
      await sendReminderEmail(inquiry.data, env);
      markContactRequestReminderSent(inquiry.id);
      sent += 1;
    } catch (error) {
      console.error('Daily reminder delivery failed:', error.message);
      skipped += 1;
    }
  }
  return { sent, skipped, date };
}
