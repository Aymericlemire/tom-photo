// Affiche le formulaire de contact et gere le calendrier de reservation.
import { api } from '../services/api.js';
import { escapeText as e } from '../utils/escape-text.js';
import { pageIntro } from './editorial.js';

export function renderContact(contact, site) {
  return `${pageIntro(contact.eyebrow, contact.title, contact.intro)}
    <section class="section-wrap contact-layout">
      <form class="contact-form" id="contact-form">
        <div class="contact-form__intro" id="contact-intro"><h2>${e(contact.formTitle)}</h2>
          <p>Choisissez une date, puis décrivez votre projet. Votre demande sera confirmée après échange avec Tom.</p>
          <p class="form-intro">${e(contact.formIntro)}</p></div>
        <section class="booking-calendar" id="booking-calendar" aria-labelledby="calendar-heading">
          <div class="booking-calendar__heading"><div><span class="eyebrow eyebrow--dark">Étape 1 · ${e(contact.calendarEyebrow)}</span>
            <h3 id="calendar-heading" tabindex="-1">${e(contact.calendarTitle)}</h3></div></div>
          <div class="calendar-nav"><button type="button" id="previous-month" aria-label="Mois précédent">←</button>
            <h4 id="month-label" aria-live="polite"></h4><button type="button" id="next-month" aria-label="Mois suivant">→</button></div>
          <div class="calendar-grid" id="calendar-grid" role="group"></div>
          <p class="booking-note">${e(contact.calendarSelectHint)}</p>
          <p class="booking-note" id="calendar-status" aria-live="polite"></p>
          <button type="button" class="button button--outline button--small booking-calendar__retry" id="calendar-retry" hidden>Réessayer</button>
        </section>
        <input type="hidden" name="date"><input type="hidden" name="time">
        <fieldset class="contact-details" id="contact-details" hidden disabled>
        <legend tabindex="-1">Étape 2 · Vos coordonnées et votre projet</legend>
        <div class="booking-selection">
          <p id="booking-selection"></p>
          <button type="button" class="button button--outline button--small" id="change-date">Modifier la date</button>
        </div>
        <div class="booking-times">
          <p class="booking-time-label">Horaire souhaité (facultatif)</p>
          <div class="time-slots" id="time-slots" aria-label="Horaires indicatifs"></div>
        </div>
        <div class="form-grid">
          <label>${e(contact.nameLabel)} *<input name="name" autocomplete="name" minlength="2" maxlength="100" required></label>
          <label>${e(contact.emailLabel)} *<input name="email" type="email" autocomplete="email" maxlength="254" required></label>
          <label>${e(contact.phoneLabel)}<input name="phone" type="tel" autocomplete="tel" maxlength="40"></label>
          <label>${e(contact.serviceLabel)} *<select name="service" required><option value="" disabled selected>${e(contact.servicePlaceholder)}</option>
            ${contact.services.map((service) => `<option value="${e(service)}">${e(service)}</option>`).join('')}</select></label>
          <label class="field-wide">${e(contact.locationLabel)}<input name="location" maxlength="160"></label>
          <label class="field-wide">${e(contact.messageLabel)} *<textarea name="message" minlength="5" maxlength="4000" rows="6" placeholder="${e(contact.projectPlaceholder)}" required></textarea></label>
          <label class="honeypot" aria-hidden="true">Site web<input name="website" tabindex="-1" autocomplete="off"></label>
        </div><p class="booking-note">${e(contact.reservationNote)}</p>
        <button class="button button--dark" type="submit">${e(contact.submitLabel)}</button>
        <p id="contact-status" role="status" aria-live="polite"></p>
        </fieldset>
        <section class="booking-confirmation" id="booking-confirmation" aria-labelledby="confirmation-heading" hidden>
          <span class="eyebrow eyebrow--dark">Étape 3</span>
          <h2 id="confirmation-heading" tabindex="-1">Demande enregistrée</h2>
          <p id="confirmation-selection"></p>
          <p id="confirmation-message" role="status" aria-live="polite"></p>
          <p>La date et l’horaire souhaités restent à confirmer après échange avec Tom.</p>
          <button type="button" class="button button--outline" id="new-request">Faire une nouvelle demande</button>
        </section>
      </form>
      <aside class="contact-panel"><span class="eyebrow">${e(contact.panelEyebrow)}</span>
        <h2>${e(contact.panelTitle)}</h2><p>${e(contact.panelDescription)}</p>
        <dl><div><dt>${e(contact.emailLabel)}</dt><dd><a href="mailto:${e(site.email)}">${e(site.email)}</a></dd></div>
          ${site.phone ? `<div><dt>${e(contact.phoneLabel)}</dt><dd><a href="tel:${e(site.phone.replace(/[^\d+]/g, ''))}">${e(site.phone)}</a></dd></div>` : ''}
          <div><dt>${e(contact.zoneLabel)}</dt><dd>${e(site.city)} et alentours</dd></div></dl>
      </aside>
    </section>`;
}

function dateValue(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function isOccupied(time, slots) {
  const [hours, minutes] = time.split(':').map(Number);
  const start = hours * 60 + minutes;
  return slots.some((slot) => {
    const [hour, minute] = slot.time.split(':').map(Number);
    const occupied = hour * 60 + minute;
    return start < occupied + (Number.isInteger(slot.duration) ? slot.duration : 60) && occupied < start + 60;
  });
}

export function setupContact(contact) {
  const form = document.querySelector('#contact-form');
  const grid = document.querySelector('#calendar-grid');
  const calendar = document.querySelector('#booking-calendar');
  const intro = document.querySelector('#contact-intro');
  const status = document.querySelector('#calendar-status');
  const slotsElement = document.querySelector('#time-slots');
  const retry = document.querySelector('#calendar-retry');
  const selection = document.querySelector('#booking-selection');
  const details = document.querySelector('#contact-details');
  const confirmation = document.querySelector('#booking-confirmation');
  const previous = document.querySelector('#previous-month');
  let visibleMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let taken = [];
  let ready = false;
  let requestNumber = 0;
  let selectedDate = '';
  let selectedTime = '';
  let step = 'date';

  function draw() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const first = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
    const lastDay = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
    const blanks = (first.getDay() + 6) % 7;
    document.querySelector('#month-label').textContent = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(first);
    previous.disabled = first.getFullYear() === today.getFullYear() && first.getMonth() === today.getMonth();
    grid.setAttribute('aria-label', `Calendrier, ${document.querySelector('#month-label').textContent}`);
    const days = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((day) => `<span class="day-name" aria-hidden="true">${day}</span>`);
    for (let i = 0; i < blanks; i += 1) days.push('<span class="day-cell empty" aria-hidden="true"></span>');
    for (let day = 1; day <= lastDay; day += 1) {
      const date = new Date(first.getFullYear(), first.getMonth(), day);
      const value = dateValue(date);
      const daySlots = taken.filter((slot) => slot.date === value);
      const unavailable = contact.unavailableDates.includes(value)
        || (ready && !contact.times.some((time) => !isOccupied(time, daySlots)));
      const disabled = date < today || unavailable || !ready;
      const label = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
      days.push(`<button type="button" data-date="${value}" class="day-cell${date.getTime() === today.getTime() ? ' today' : ''}${selectedDate === value ? ' selected' : ''}${unavailable ? ' unavailable' : ''}" aria-pressed="${selectedDate === value}" aria-label="${e(label)}${unavailable ? ` — ${e(contact.calendarUnavailable)}` : ''}" ${disabled ? 'disabled' : ''}>${day}</button>`);
    }
    grid.innerHTML = days.join('');
    form.elements.date.value = selectedDate;
    form.elements.time.value = selectedTime;
    calendar.hidden = step !== 'date';
    details.hidden = step !== 'details';
    details.disabled = step !== 'details';
    confirmation.hidden = step !== 'confirmation';
    intro.hidden = step === 'confirmation';
    if (!selectedDate) {
      selection.textContent = '';
      slotsElement.innerHTML = '';
      return;
    }
    const date = new Date(`${selectedDate}T00:00:00`);
    const label = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
    selection.innerHTML = `${e(contact.calendarSelectedPrefix)} <strong>${e(label)}</strong>`;
    const currentTime = new Date();
    const available = ready ? contact.times.filter((time) => {
      if (isOccupied(time, taken.filter((slot) => slot.date === selectedDate))) return false;
      if (date.getTime() !== today.getTime()) return true;
      const [hour, minute] = time.split(':').map(Number);
      return hour * 60 + minute > currentTime.getHours() * 60 + currentTime.getMinutes();
    }) : [];
    slotsElement.innerHTML = available.length ? available.map((time) => `<button type="button" class="slot-btn${selectedTime === time ? ' selected' : ''}" data-time="${e(time)}" aria-pressed="${selectedTime === time}">${e(time)}</button>`).join('')
      : `<p class="booking-empty">${e(contact.calendarNoTimes)}</p>`;
  }

  async function loadAvailability() {
    const currentRequest = ++requestNumber;
    ready = false;
    selectedDate = '';
    selectedTime = '';
    retry.hidden = true;
    status.textContent = 'Vérification des disponibilités…';
    draw();
    try {
      const month = `${visibleMonth.getFullYear()}-${String(visibleMonth.getMonth() + 1).padStart(2, '0')}`;
      const result = await api(`/api/appointments/taken?month=${month}`);
      if (currentRequest !== requestNumber) return;
      taken = result.taken;
      ready = true;
      status.textContent = contact.calendarNote;
    } catch (error) {
      if (currentRequest !== requestNumber) return;
      status.textContent = 'Les disponibilités ne peuvent pas être vérifiées. Contactez-nous pour connaître les créneaux libres.';
      retry.hidden = false;
      console.error('Disponibilités indisponibles :', error);
    }
    draw();
  }

  grid.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-date]');
    if (!button) return;
    if (selectedDate !== button.dataset.date) selectedTime = '';
    selectedDate = button.dataset.date;
    step = 'details';
    draw();
    details.querySelector('legend').focus();
  });
  slotsElement.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-time]');
    if (!button) return;
    selectedTime = selectedTime === button.dataset.time ? '' : button.dataset.time;
    draw();
    slotsElement.querySelector(`button[data-time="${button.dataset.time}"]`).focus();
  });
  document.querySelector('#change-date').addEventListener('click', () => {
    step = 'date';
    draw();
    grid.querySelector(`button[data-date="${selectedDate}"]`)?.focus();
  });
  document.querySelector('#new-request').addEventListener('click', () => {
    form.reset();
    step = 'date';
    loadAvailability();
    document.querySelector('#calendar-heading').focus();
  });
  retry.addEventListener('click', loadAvailability);
  for (const [id, offset] of [['previous-month', -1], ['next-month', 1]]) {
    document.querySelector(`#${id}`).addEventListener('click', () => {
      visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + offset, 1);
      loadAvailability();
    });
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const resultElement = document.querySelector('#contact-status');
    if (!selectedDate) {
      resultElement.className = 'form-status form-status--error';
      resultElement.textContent = 'Choisissez d’abord une date dans le calendrier.';
      return;
    }
    const button = form.querySelector('button[type="submit"]');
    const body = JSON.stringify(Object.fromEntries(new FormData(form)));
    details.disabled = true;
    button.textContent = 'Envoi en cours…';
    resultElement.textContent = '';
    try {
      const result = await api('/api/contact', {
        method: 'POST', body
      });
      step = 'confirmation';
      document.querySelector('#confirmation-selection').textContent = `${selection.textContent}${selectedTime ? ` à ${selectedTime}` : ''}`;
      document.querySelector('#confirmation-message').textContent = result.message;
      draw();
      document.querySelector('#confirmation-heading').focus();
    } catch (error) {
      resultElement.className = 'form-status form-status--error';
      resultElement.textContent = error.message;
    } finally {
      details.disabled = step !== 'details';
      button.textContent = contact.submitLabel;
    }
  });
  loadAvailability();
}
