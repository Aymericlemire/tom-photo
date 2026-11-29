// Traite les requetes API des contacts et activites du CRM.
import { crm } from '../database.js';
import { crmActivityCompletionSchema, crmActivitySchema, crmContactSchema, crmContactUpdateSchema, crmStageSchema } from '../validators/schema.js';

export const getApiAdminCrm = (request, response) => {
  const query = typeof request.query.q === 'string' ? request.query.q.trim() : '';
  const rawStage = typeof request.query.stage === 'string' ? request.query.stage.trim() : '';
  if (rawStage && !crmStageSchema.safeParse(rawStage).success) {
    response.status(400).json({ error: 'Le filtre de suivi CRM est invalide.' });
    return;
  }
  response.set('Cache-Control', 'no-store');
  response.json(crm.list({ query, stage: rawStage }));
};

export const postApiAdminCrm = (request, response) => {
  const parsed = crmContactSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      error: 'Certaines informations du contact sont invalides.',
      fields: parsed.error.issues.map(({ path, message }) => ({ field: path.join('.'), message }))
    });
    return;
  }
  const result = crm.create(parsed.data);
  response.set('Cache-Control', 'no-store');
  response.status(result.created ? 201 : 200).json(result);
};

export const patchApiAdminCrmId = (request, response) => {
  const id = Number(request.params.id);
  const parsed = crmContactUpdateSchema.safeParse(request.body);
  if (!Number.isSafeInteger(id) || id < 1 || !parsed.success) {
    response.status(400).json({ error: 'Le contact ou les informations à modifier sont invalides.' });
    return;
  }
  try {
    const contact = crm.update(id, parsed.data);
    if (!contact) {
      response.status(404).json({ error: 'Cette fiche client n’existe plus.' });
      return;
    }
    response.set('Cache-Control', 'no-store');
    response.json({ contact });
  } catch (error) {
    if (error.code === 'CRM_DUPLICATE_IDENTITY') {
      response.status(409).json({ error: error.message });
      return;
    }
    throw error;
  }
};

export const postApiAdminCrmIdActivities = (request, response) => {
  const contactId = Number(request.params.id);
  const parsed = crmActivitySchema.safeParse(request.body);
  if (!Number.isSafeInteger(contactId) || contactId < 1 || !parsed.success) {
    response.status(400).json({ error: 'La relance ou la note est invalide.' });
    return;
  }
  const activity = crm.createActivity(contactId, parsed.data);
  if (!activity) {
    response.status(404).json({ error: 'Cette fiche client n’existe plus.' });
    return;
  }
  response.set('Cache-Control', 'no-store');
  response.status(201).json({ activity });
};

export const patchApiAdminCrmIdActivitiesActivityId = (request, response) => {
  const contactId = Number(request.params.id);
  const activityId = Number(request.params.activityId);
  const parsed = crmActivityCompletionSchema.safeParse(request.body);
  if (!Number.isSafeInteger(contactId) || contactId < 1 ||
      !Number.isSafeInteger(activityId) || activityId < 1 || !parsed.success) {
    response.status(400).json({ error: 'La relance ou son état est invalide.' });
    return;
  }
  const activity = crm.updateActivity(contactId, activityId, parsed.data.completed);
  if (!activity) {
    response.status(404).json({ error: 'Cette relance n’existe plus.' });
    return;
  }
  response.set('Cache-Control', 'no-store');
  response.json({ activity });
};

export const deleteApiAdminCrmIdActivitiesActivityId = (request, response) => {
  const contactId = Number(request.params.id);
  const activityId = Number(request.params.activityId);
  if (!Number.isSafeInteger(contactId) || contactId < 1 ||
      !Number.isSafeInteger(activityId) || activityId < 1) {
    response.status(400).json({ error: 'La fiche ou la relance sélectionnée est invalide.' });
    return;
  }
  if (!crm.deleteActivity(contactId, activityId)) {
    response.status(404).json({ error: 'Cette relance n’existe plus.' });
    return;
  }
  response.status(204).end();
};
