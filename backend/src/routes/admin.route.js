import { Router } from 'express';
import { adminController } from '../controllers/admin.controller.js';
import { requireAdmin } from '../middlewares/admin.middleware.js';

const router = Router();

router.use(requireAdmin);

// Dashboard
router.get('/stats', adminController.getStats);

// Users
router.get('/users', adminController.listUsers);
router.get('/users/:id', adminController.getUser);
router.put('/users/:id', adminController.updateUser);
router.put('/users/:id/role', adminController.toggleUserRole);
router.delete('/users/:id', adminController.deleteUser);

// Jobs
router.get('/jobs', adminController.listJobs);
router.get('/jobs/:id', adminController.getJob);
router.put('/jobs/:id', adminController.updateJob);
router.delete('/jobs/:id', adminController.deleteJob);

// Plans
router.get('/plans', adminController.listPlans);
router.get('/plans/:id', adminController.getPlan);
router.post('/plans', adminController.createPlan);
router.put('/plans/:id', adminController.updatePlan);
router.delete('/plans/:id', adminController.deletePlan);

// Subscriptions
router.get('/subscriptions', adminController.listSubscriptions);
router.put('/subscriptions/:id', adminController.updateSubscription);

// Invoices
router.get('/invoices', adminController.listInvoices);

// Voices (admin)
router.get('/voices', adminController.listAllVoices);
router.post('/voices', adminController.adminCreateVoice);
router.put('/voices/:id/toggle', adminController.toggleVoiceActive);
router.delete('/voices/:id', adminController.adminDeleteVoice);

// Languages (admin)
router.get('/languages', adminController.listAllLanguages);

export default router;
