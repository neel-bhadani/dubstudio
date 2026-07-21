import express from 'express';
import { billingController } from '../controllers/billing.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.get('/plans', requireAuth, billingController.getPlans);
router.get('/subscription', requireAuth, billingController.getSubscription);
router.get('/invoices', requireAuth, billingController.getInvoices);
router.post('/change-plan', requireAuth, billingController.changePlan);
router.post('/cancel', requireAuth, billingController.cancelSubscription);
router.post('/create-checkout-session', requireAuth, billingController.createCheckoutSession);
router.post('/create-portal-session', requireAuth, billingController.createPortalSession);

export default router;
