/**
 * tasks-controller.js
 * ───────────────────────────────────────────────────────────────────────────
 * Contrôleur API pour la gestion des tâches et rappels administratifs.
 * Routes protégées par requireAdmin.
 * ───────────────────────────────────────────────────────────────────────────
 */
import { Router } from 'express';
import { z } from 'zod';

const router = Router();

// Schémas de validation Zod
const taskSchema = z.object({
  title: z.string().min(3, 'Le titre doit contenir au moins 3 caractères').max(255),
  description: z.string().optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  status: z.enum(['pending', 'in_progress', 'done', 'cancelled']).optional(),
  due_date: z.string().datetime().optional().nullable(),
  client_id: z.number().optional().nullable(),
  appointment_id: z.number().optional().nullable(),
  quote_id: z.number().optional().nullable(),
  invoice_id: z.number().optional().nullable(),
  assigned_to: z.string().optional().nullable(),
  notes: z.string().optional(),
});

export function createTasksRouter(taskStore) {
  /**
   * GET /api/admin/tasks
   * Récupère toutes les tâches (avec filtrage optionnel)
   * Query params:
   *   - filter: "pending" | "overdue" | "due-soon" | "all" (défaut: all)
   *   - client_id: filtrer par client
   *   - status: filtrer par statut
   */
  router.get('/tasks', (req, res) => {
    try {
      const { filter = 'all', client_id, status } = req.query;

      let tasks = [];

      if (filter === 'pending') {
        tasks = taskStore.getPending();
      } else if (filter === 'overdue') {
        tasks = taskStore.getOverdue();
      } else if (filter === 'due-soon') {
        tasks = taskStore.getDue();
      } else if (client_id) {
        tasks = taskStore.getByClient(Number(client_id));
      } else if (status) {
        tasks = taskStore.getByStatus(status);
      } else {
        tasks = taskStore.getAll();
      }

      res.json(tasks);
    } catch (error) {
      console.error('Erreur lors de la récupération des tâches :', error);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  /**
   * GET /api/admin/tasks/:id
   * Récupère une tâche spécifique
   */
  router.get('/tasks/:id', (req, res) => {
    try {
      const task = taskStore.getById(Number(req.params.id));
      if (!task) {
        return res.status(404).json({ error: 'Tâche non trouvée' });
      }
      res.json(task);
    } catch (error) {
      console.error('Erreur lors de la récupération de la tâche :', error);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  /**
   * POST /api/admin/tasks
   * Crée une nouvelle tâche
   * Body: { title, description?, priority?, status?, due_date?, client_id?, appointment_id?, ... }
   */
  router.post('/tasks', (req, res) => {
    try {
      const validatedData = taskSchema.parse(req.body);
      const task = taskStore.create(validatedData);
      res.status(201).json(task);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ errors: error.errors });
      }
      console.error('Erreur lors de la création de la tâche :', error);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  /**
   * PATCH /api/admin/tasks/:id
   * Met à jour une tâche existante
   */
  router.patch('/tasks/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      const existing = taskStore.getById(id);
      if (!existing) {
        return res.status(404).json({ error: 'Tâche non trouvée' });
      }

      const validatedData = taskSchema.parse(req.body);
      const updated = taskStore.updateTask(id, validatedData);
      res.json(updated);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ errors: error.errors });
      }
      console.error('Erreur lors de la mise à jour de la tâche :', error);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  /**
   * PATCH /api/admin/tasks/:id/status
   * Mise à jour rapide du statut d'une tâche
   * Body: { status: "pending" | "in_progress" | "done" | "cancelled" }
   */
  router.patch('/tasks/:id/status', (req, res) => {
    try {
      const id = Number(req.params.id);
      const { status } = req.body;

      if (!['pending', 'in_progress', 'done', 'cancelled'].includes(status)) {
        return res.status(400).json({ error: 'Statut invalide' });
      }

      const existing = taskStore.getById(id);
      if (!existing) {
        return res.status(404).json({ error: 'Tâche non trouvée' });
      }

      const updated = taskStore.updateStatus(id, status);
      res.json(updated);
    } catch (error) {
      console.error('Erreur lors de la mise à jour du statut :', error);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  /**
   * DELETE /api/admin/tasks/:id
   * Supprime une tâche
   */
  router.delete('/tasks/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      const existing = taskStore.getById(id);
      if (!existing) {
        return res.status(404).json({ error: 'Tâche non trouvée' });
      }

      taskStore.delete(id);
      res.status(204).send();
    } catch (error) {
      console.error('Erreur lors de la suppression de la tâche :', error);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  /**
   * GET /api/admin/tasks/client/:clientId
   * Récupère les tâches associées à un client
   */
  router.get('/tasks/client/:clientId', (req, res) => {
    try {
      const tasks = taskStore.getByClient(Number(req.params.clientId));
      res.json(tasks);
    } catch (error) {
      console.error('Erreur lors de la récupération des tâches du client :', error);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  /**
   * GET /api/admin/tasks/appointment/:appointmentId
   * Récupère les tâches associées à une réservation
   */
  router.get('/tasks/appointment/:appointmentId', (req, res) => {
    try {
      const tasks = taskStore.getByAppointment(Number(req.params.appointmentId));
      res.json(tasks);
    } catch (error) {
      console.error('Erreur lors de la récupération des tâches du RDV :', error);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  /**
   * GET /api/admin/tasks/quote/:quoteId
   * Récupère les tâches associées à un devis
   */
  router.get('/tasks/quote/:quoteId', (req, res) => {
    try {
      const tasks = taskStore.getByQuote(Number(req.params.quoteId));
      res.json(tasks);
    } catch (error) {
      console.error('Erreur lors de la récupération des tâches du devis :', error);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  /**
   * GET /api/admin/tasks/invoice/:invoiceId
   * Récupère les tâches associées à une facture
   */
  router.get('/tasks/invoice/:invoiceId', (req, res) => {
    try {
      const tasks = taskStore.getByInvoice(Number(req.params.invoiceId));
      res.json(tasks);
    } catch (error) {
      console.error('Erreur lors de la récupération des tâches de la facture :', error);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  return router;
}
