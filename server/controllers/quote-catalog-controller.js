// Gère le catalogue de prestations réservé à l'administration.
import { quoteCatalog } from '../database.js';
import { quoteCatalogItemSchema } from '../validators/schema.js';

export const getApiAdminQuoteCatalog = (_request, response) => {
  response.set('Cache-Control', 'no-store');
  response.json({ items: quoteCatalog.list() });
};

export const postApiAdminQuoteCatalog = (request, response) => {
  const parsed = quoteCatalogItemSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: 'Vérifiez la description, le prix TTC et le taux de TVA de la prestation.' });
    return;
  }
  response.status(201).json({ item: quoteCatalog.create(parsed.data) });
};

export const putApiAdminQuoteCatalogId = (request, response) => {
  const id = Number(request.params.id);
  const parsed = quoteCatalogItemSchema.safeParse(request.body);
  if (!Number.isSafeInteger(id) || id < 1 || !parsed.success) {
    response.status(400).json({ error: 'La prestation ou ses informations sont invalides.' });
    return;
  }
  const item = quoteCatalog.update(id, parsed.data);
  if (!item) {
    response.status(404).json({ error: 'Cette prestation n’existe plus.' });
    return;
  }
  response.json({ item });
};

export const deleteApiAdminQuoteCatalogId = (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    response.status(400).json({ error: 'La prestation sélectionnée est invalide.' });
    return;
  }
  if (!quoteCatalog.delete(id)) {
    response.status(404).json({ error: 'Cette prestation n’existe plus.' });
    return;
  }
  response.status(204).end();
};
