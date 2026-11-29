/**
 * Gestionnaire de suivi des emails automatisés.
 * Interface pour visualiser les envois, erreurs, et resend manuels.
 */

import { api } from '../services/api.js';
import { escapeText as e } from '../utils/escape-text.js';

export function createEmailsPanel(container, showStatus) {
  let emailLogs = [];
  let stats = {};
  let filter = 'all'; // all, sent, error
  let busy = false;

  /**
   * Charge les logs d'emails depuis l'API
   */
  async function load() {
    busy = true;
    try {
      const response = await api('/api/admin/email-logs');
      emailLogs = response.logs || [];
      stats = response.stats || { total: 0, sent: 0, failed: 0, types: 0 };
      await render();
    } catch (error) {
      showStatus(`Erreur: ${error.message}`, true);
    } finally {
      busy = false;
    }
  }

  /**
   * Formate une date ISO en français
   */
  function formatDate(isoDate) {
    try {
      return new Intl.DateTimeFormat('fr-FR', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit'
      }).format(new Date(isoDate));
    } catch {
      return isoDate;
    }
  }

  /**
   * Renvoie manuellement un email en erreur
   */
  async function resendEmail(logId, recipientEmail) {
    if (!confirm(`Êtes-vous sûr de vouloir renvoyer cet email à ${recipientEmail}?`)) {
      return;
    }

    busy = true;
    try {
      const response = await api(`/api/admin/email-logs/${logId}/resend`, {
        method: 'POST'
      });
      showStatus(`✓ ${response.message}`, false);
      // Recharge les logs
      await load();
    } catch (error) {
      showStatus(`✗ ${error.message}`, true);
    } finally {
      busy = false;
    }
  }

  /**
   * Affiche le panel
   */
  async function render() {
    const filtered = emailLogs.filter(log => {
      if (filter === 'all') return true;
      if (filter === 'sent') return log.success === 1;
      if (filter === 'error') return log.success === 0;
      return true;
    });

    let html = `
      <div class="emails-panel">
        <!-- En-tête -->
        <div class="emails-header">
          <h2>Suivi des emails</h2>
          <div class="emails-stats">
            <div class="stat">
              <div class="stat-value">${stats.total}</div>
              <div class="stat-label">Total</div>
            </div>
            <div class="stat">
              <div class="stat-value" style="color: #4CAF50">${stats.sent || 0}</div>
              <div class="stat-label">Envoyés</div>
            </div>
            <div class="stat">
              <div class="stat-value" style="color: #F44336">${stats.failed || 0}</div>
              <div class="stat-label">Erreurs</div>
            </div>
            <div class="stat">
              <div class="stat-value">${stats.types || 0}</div>
              <div class="stat-label">Types</div>
            </div>
          </div>
        </div>

        <!-- Filtres -->
        <div class="emails-filters">
          <button class="filter-btn ${filter === 'all' ? 'active' : ''}" data-filter="all">
            Tous (${emailLogs.length})
          </button>
          <button class="filter-btn ${filter === 'sent' ? 'active' : ''}" data-filter="sent">
            Envoyés (${emailLogs.filter(l => l.success === 1).length})
          </button>
          <button class="filter-btn ${filter === 'error' ? 'active' : ''}" data-filter="error">
            Erreurs (${emailLogs.filter(l => l.success === 0).length})
          </button>
        </div>

        <!-- Liste des emails -->
        <div class="emails-list">
          ${filtered.length > 0 ? filtered.sort((a, b) => new Date(b.sent_at) - new Date(a.sent_at)).map(log => `
            <article class="email-card email-card--${log.success ? 'sent' : 'error'}" style="border-left: 4px solid ${
              log.success ? '#4CAF50' : '#F44336'
            }">
              <div class="email-header">
                <div>
                  <strong>${e(log.recipient_name || log.recipient_email)}</strong>
                  <div class="email-email">${e(log.recipient_email)}</div>
                </div>
                <span class="email-badge email-badge--${log.success ? 'sent' : 'error'}">
                  ${log.success ? '✓ Envoyé' : '✗ Erreur'}
                </span>
              </div>
              
              <div class="email-content">
                <div class="email-type">
                  ${log.type === 'invoice' ? '📄 Facture envoyée' :
                    log.type === 'invoice_manual' ? '📧 Facture (envoi manuel)' :
                    log.type === 'quote' ? '▤ Devis envoyé' :
                    log.type === 'confirmation' ? '📧 Confirmation' :
                    log.type === 'reminder' ? '🔔 Rappel' :
                    log.type === 'contact' ? '✉️ Demande de contact' :
                    e(log.type)}
                </div>
                <div class="email-subject">Sujet: ${e(log.subject)}</div>
                <div class="email-metadata">
                  ${log.sent_at ? `<span>Envoyé le ${e(formatDate(log.sent_at))}</span>` : ''}
                  ${!log.success && log.error_message ? `<span class="email-error">Erreur: ${e(log.error_message)}</span>` : ''}
                </div>
              </div>

              ${!log.success ? `
                <div class="email-actions">
                  <button class="button button--small button--success" data-action="resend" data-id="${log.id}" data-email="${e(log.recipient_email)}">
                    🔄 Renvoyer
                  </button>
                </div>
              ` : ''}
            </article>
          `).join('') : `
            <div class="emails-empty">
              <p>Aucun email ${filter !== 'all' ? 'dans cette catégorie' : 'pour l\'instant'}.</p>
              <p>Les factures, devis et autres notifications apparaîtront ici.</p>
            </div>
          `}
        </div>
      </div>
    `;

    container.innerHTML = html;

    // Événements de filtrage
    container.querySelectorAll('.filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        filter = btn.dataset.filter;
        render();
      });
    });

    // Événements de resend
    container.querySelectorAll('[data-action="resend"]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const logId = btn.dataset.id;
        const email = btn.dataset.email;
        await resendEmail(logId, email);
      });
    });
  }

  // Interface publique
  return {
    async load() {
      await load();
    },
    isBusy() {
      return busy;
    },
    isDirty() {
      return false;
    },
    confirmDiscard() {
      return true;
    }
  };
}
