import { billingService } from '../services/billing.service.js';

export const billingController = {
  async getPlans(req, res) {
    try {
      const plans = await billingService.getPlans();
      res.json(plans);
    } catch (err) {
      res.status(err.statusCode || 500).json({ message: err.message || 'Server error.' });
    }
  },

  async getSubscription(req, res) {
    try {
      const sub = await billingService.getSubscription(req.userId);
      res.json(sub);
    } catch (err) {
      res.status(err.statusCode || 500).json({ message: err.message || 'Server error.' });
    }
  },

  async getInvoices(req, res) {
    try {
      const invoices = await billingService.getInvoices(req.userId);
      res.json(invoices);
    } catch (err) {
      res.status(err.statusCode || 500).json({ message: err.message || 'Server error.' });
    }
  },

  async changePlan(req, res) {
    try {
      const { planKey } = req.body;
      if (!planKey) return res.status(400).json({ message: 'planKey is required.' });

      const result = await billingService.changePlan(req.userId, planKey);
      res.json(result);
    } catch (err) {
      res.status(err.statusCode || 500).json({ message: err.message || 'Server error.' });
    }
  },

  async cancelSubscription(req, res) {
    try {
      const result = await billingService.cancelSubscription(req.userId);
      res.json(result);
    } catch (err) {
      res.status(err.statusCode || 500).json({ message: err.message || 'Server error.' });
    }
  },

  async createCheckoutSession(req, res) {
    try {
      const { planKey } = req.body;
      if (!planKey) return res.status(400).json({ message: 'planKey is required.' });

      const result = await billingService.createCheckoutSession(req.userId, planKey);
      res.json(result);
    } catch (err) {
      res.status(err.statusCode || 500).json({ message: err.message || 'Server error.' });
    }
  },

  async createPortalSession(req, res) {
    try {
      const result = await billingService.createPortalSession(req.userId);
      res.json(result);
    } catch (err) {
      res.status(err.statusCode || 500).json({ message: err.message || 'Server error.' });
    }
  },
};
