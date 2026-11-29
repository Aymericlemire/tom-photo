// Associe les routes HTTP aux controleurs de l'API.
import { Router } from 'express';
import { contactLimiter, loginLimiter, requireAdmin, receiptUpload, upload } from '../middleware/api-security.js';
import { getApiHealth, getApiContent, postApiContact } from '../controllers/public-controller.js';
import { getApiAdminSession, postApiAdminLogin, postApiAdminLogout } from '../controllers/auth-controller.js';
import { getApiAdminContent, putApiAdminContent, postApiAdminUploads } from '../controllers/content-controller.js';
import { getApiAdminInquiries, patchApiAdminInquiriesId, deleteApiAdminInquiriesId, postApiAdminInquiriesIdNotify, postApiAdminRemindersRun } from '../controllers/inquiries-controller.js';
import { getApiAdminCrm, postApiAdminCrm, patchApiAdminCrmId, postApiAdminCrmIdActivities, patchApiAdminCrmIdActivitiesActivityId, deleteApiAdminCrmIdActivitiesActivityId } from '../controllers/crm-controller.js';
import { getApiAdminAppointments, postApiAdminAppointments, patchApiAdminAppointmentsId, deleteApiAdminAppointmentsId, patchApiAdminAppointmentsIdPaid, getApiAppointmentsTaken } from '../controllers/appointments-controller.js';
import { getApiAdminQuotes, postApiAdminQuotes, patchApiAdminQuotesId, deleteApiAdminQuotesId, postApiAdminQuotesIdSend, getApiAdminQuotePdf, getApiAdminQuoteSettings, putApiAdminQuoteSettings } from '../controllers/quotes-controller.js';
import { getApiAdminQuoteCatalog, postApiAdminQuoteCatalog, putApiAdminQuoteCatalogId, deleteApiAdminQuoteCatalogId } from '../controllers/quote-catalog-controller.js';
import { getApiAdminInvoices, postApiAdminInvoices, getApiAdminInvoicePdf, postApiAdminInvoicePayment, postApiAdminInvoicesSend } from '../controllers/invoices-controller.js';
import { postApiAdminAccountingEntries, putApiAdminAccountingEntriesId, deleteApiAdminAccountingEntriesId, getApiAdminAccountingEntries, postApiAdminAccountingReceipts, getApiAdminAccountingReceiptsFilename, getApiAdminAccounting } from '../controllers/accounting-controller.js';
import { getApiAdminEmailLogs, postApiAdminEmailLogsIdResend } from '../controllers/email-logs-controller.js';
import { createTasksRouter } from '../controllers/tasks-controller.js';

export const apiRouter = Router();

apiRouter.get('/api/health', getApiHealth);
apiRouter.get('/api/content', getApiContent);
apiRouter.post('/api/contact', contactLimiter, postApiContact);
apiRouter.get('/api/admin/session', getApiAdminSession);
apiRouter.post('/api/admin/login', loginLimiter, postApiAdminLogin);
apiRouter.post('/api/admin/logout', requireAdmin, postApiAdminLogout);
apiRouter.get('/api/admin/content', requireAdmin, getApiAdminContent);
apiRouter.get('/api/admin/inquiries', requireAdmin, getApiAdminInquiries);
apiRouter.patch('/api/admin/inquiries/:id', requireAdmin, patchApiAdminInquiriesId);
apiRouter.delete('/api/admin/inquiries/:id', requireAdmin, deleteApiAdminInquiriesId);
apiRouter.get('/api/admin/crm', requireAdmin, getApiAdminCrm);
apiRouter.post('/api/admin/crm', requireAdmin, postApiAdminCrm);
apiRouter.patch('/api/admin/crm/:id', requireAdmin, patchApiAdminCrmId);
apiRouter.post('/api/admin/crm/:id/activities', requireAdmin, postApiAdminCrmIdActivities);
apiRouter.patch('/api/admin/crm/:id/activities/:activityId', requireAdmin, patchApiAdminCrmIdActivitiesActivityId);
apiRouter.delete('/api/admin/crm/:id/activities/:activityId', requireAdmin, deleteApiAdminCrmIdActivitiesActivityId);
apiRouter.post('/api/admin/inquiries/:id/notify', requireAdmin, postApiAdminInquiriesIdNotify);
apiRouter.post('/api/admin/reminders/run', requireAdmin, postApiAdminRemindersRun);
apiRouter.get('/api/admin/appointments', requireAdmin, getApiAdminAppointments);
apiRouter.post('/api/admin/appointments', requireAdmin, postApiAdminAppointments);
apiRouter.patch('/api/admin/appointments/:id', requireAdmin, patchApiAdminAppointmentsId);
apiRouter.delete('/api/admin/appointments/:id', requireAdmin, deleteApiAdminAppointmentsId);
apiRouter.patch('/api/admin/appointments/:id/paid', requireAdmin, patchApiAdminAppointmentsIdPaid);
apiRouter.get('/api/appointments/taken', getApiAppointmentsTaken);
apiRouter.get('/api/admin/quotes', requireAdmin, getApiAdminQuotes);
apiRouter.post('/api/admin/quotes', requireAdmin, postApiAdminQuotes);
apiRouter.get('/api/admin/quote-settings', requireAdmin, getApiAdminQuoteSettings);
apiRouter.put('/api/admin/quote-settings', requireAdmin, putApiAdminQuoteSettings);
apiRouter.get('/api/admin/quote-catalog', requireAdmin, getApiAdminQuoteCatalog);
apiRouter.post('/api/admin/quote-catalog', requireAdmin, postApiAdminQuoteCatalog);
apiRouter.put('/api/admin/quote-catalog/:id', requireAdmin, putApiAdminQuoteCatalogId);
apiRouter.delete('/api/admin/quote-catalog/:id', requireAdmin, deleteApiAdminQuoteCatalogId);
apiRouter.patch('/api/admin/quotes/:id', requireAdmin, patchApiAdminQuotesId);
apiRouter.delete('/api/admin/quotes/:id', requireAdmin, deleteApiAdminQuotesId);
apiRouter.get('/api/admin/quotes/:id/pdf', requireAdmin, getApiAdminQuotePdf);
apiRouter.post('/api/admin/quotes/:id/send', requireAdmin, postApiAdminQuotesIdSend);
apiRouter.get('/api/admin/invoices', requireAdmin, getApiAdminInvoices);
apiRouter.post('/api/admin/invoices', requireAdmin, postApiAdminInvoices);
apiRouter.get('/api/admin/invoices/:id/pdf', requireAdmin, getApiAdminInvoicePdf);
apiRouter.post('/api/admin/invoices/:id/send', requireAdmin, postApiAdminInvoicesSend);
apiRouter.post('/api/admin/invoices/:id/payments', requireAdmin, postApiAdminInvoicePayment);
apiRouter.get('/api/admin/email-logs', requireAdmin, getApiAdminEmailLogs);
apiRouter.post('/api/admin/email-logs/:id/resend', requireAdmin, postApiAdminEmailLogsIdResend);
apiRouter.post('/api/admin/accounting/entries', requireAdmin, postApiAdminAccountingEntries);
apiRouter.put('/api/admin/accounting/entries/:id', requireAdmin, putApiAdminAccountingEntriesId);
apiRouter.delete('/api/admin/accounting/entries/:id', requireAdmin, deleteApiAdminAccountingEntriesId);
apiRouter.get('/api/admin/accounting/entries', requireAdmin, getApiAdminAccountingEntries);
apiRouter.post('/api/admin/accounting/receipts', requireAdmin, receiptUpload.single('file'), postApiAdminAccountingReceipts);
apiRouter.get('/api/admin/accounting/receipts/:filename', requireAdmin, getApiAdminAccountingReceiptsFilename);
apiRouter.get('/api/admin/accounting', requireAdmin, getApiAdminAccounting);
apiRouter.put('/api/admin/content', requireAdmin, putApiAdminContent);
apiRouter.post('/api/admin/uploads', requireAdmin, upload.single('file'), postApiAdminUploads);

// Routes des tâches (PHASE 6)
export function setupTaskRoutes(apiRouter, tasks) {
  const tasksRouter = createTasksRouter(tasks);
  apiRouter.use('/api/admin', tasksRouter);
}
