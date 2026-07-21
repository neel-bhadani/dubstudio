import { adminService } from '../services/admin.service.js';

export const adminController = {
    // ─── Dashboard ────────────────────────────────────────────────────
    async getStats(req, res, next) {
        try {
            const stats = await adminService.getStats();
            res.json(stats);
        } catch (err) {
            next(err);
        }
    },

    // ─── Users ────────────────────────────────────────────────────────
    async listUsers(req, res, next) {
        try {
            const { page, limit, search } = req.query;
            const result = await adminService.listUsers({
                page: parseInt(page) || 1,
                limit: parseInt(limit) || 20,
                search: search || '',
            });
            res.json(result);
        } catch (err) {
            next(err);
        }
    },

    async getUser(req, res, next) {
        try {
            const result = await adminService.getUser(req.params.id);
            res.json(result);
        } catch (err) {
            next(err);
        }
    },

    async updateUser(req, res, next) {
        try {
            const user = await adminService.updateUser(req.params.id, req.body);
            res.json({ user });
        } catch (err) {
            next(err);
        }
    },

    async toggleUserRole(req, res, next) {
        try {
            const user = await adminService.toggleUserRole(req.params.id);
            res.json({ user });
        } catch (err) {
            next(err);
        }
    },

    async deleteUser(req, res, next) {
        try {
            const result = await adminService.deleteUser(req.params.id);
            res.json(result);
        } catch (err) {
            next(err);
        }
    },

    // ─── Jobs ─────────────────────────────────────────────────────────
    async listJobs(req, res, next) {
        try {
            const { page, limit, search, status } = req.query;
            const result = await adminService.listJobs({
                page: parseInt(page) || 1,
                limit: parseInt(limit) || 20,
                search: search || '',
                status: status || '',
            });
            res.json(result);
        } catch (err) {
            next(err);
        }
    },

    async getJob(req, res, next) {
        try {
            const job = await adminService.getJob(req.params.id);
            res.json({ job });
        } catch (err) {
            next(err);
        }
    },

    async updateJob(req, res, next) {
        try {
            const job = await adminService.updateJob(req.params.id, req.body);
            res.json({ job });
        } catch (err) {
            next(err);
        }
    },

    async deleteJob(req, res, next) {
        try {
            const result = await adminService.deleteJob(req.params.id);
            res.json(result);
        } catch (err) {
            next(err);
        }
    },

    // ─── Plans ────────────────────────────────────────────────────────
    async listPlans(req, res, next) {
        try {
            const plans = await adminService.listPlans();
            res.json({ plans });
        } catch (err) {
            next(err);
        }
    },

    async getPlan(req, res, next) {
        try {
            const plan = await adminService.getPlan(req.params.id);
            res.json({ plan });
        } catch (err) {
            next(err);
        }
    },

    async createPlan(req, res, next) {
        try {
            const plan = await adminService.createPlan(req.body);
            res.status(201).json({ plan });
        } catch (err) {
            next(err);
        }
    },

    async updatePlan(req, res, next) {
        try {
            const plan = await adminService.updatePlan(req.params.id, req.body);
            res.json({ plan });
        } catch (err) {
            next(err);
        }
    },

    async deletePlan(req, res, next) {
        try {
            const result = await adminService.deletePlan(req.params.id);
            res.json(result);
        } catch (err) {
            next(err);
        }
    },

    // ─── Subscriptions ────────────────────────────────────────────────
    async listSubscriptions(req, res, next) {
        try {
            const { page, limit } = req.query;
            const result = await adminService.listSubscriptions({
                page: parseInt(page) || 1,
                limit: parseInt(limit) || 20,
            });
            res.json(result);
        } catch (err) {
            next(err);
        }
    },

    async updateSubscription(req, res, next) {
        try {
            const sub = await adminService.updateSubscription(req.params.id, req.body);
            res.json({ subscription: sub });
        } catch (err) {
            next(err);
        }
    },

    // ─── Invoices ─────────────────────────────────────────────────────
    async listInvoices(req, res, next) {
        try {
            const { page, limit } = req.query;
            const result = await adminService.listInvoices({
                page: parseInt(page) || 1,
                limit: parseInt(limit) || 20,
            });
            res.json(result);
        } catch (err) {
            next(err);
        }
    },

    // ─── Voices (Admin) ──────────────────────────────────────────────
    async listAllVoices(req, res, next) {
        try {
            const voices = await adminService.listAllVoices();
            res.json({ voices });
        } catch (err) {
            next(err);
        }
    },

    async adminCreateVoice(req, res, next) {
        try {
            const voice = await adminService.adminCreateVoice(req.body);
            res.status(201).json({ voice });
        } catch (err) {
            next(err);
        }
    },

    async adminDeleteVoice(req, res, next) {
        try {
            const result = await adminService.adminDeleteVoice(req.params.id);
            res.json(result);
        } catch (err) {
            next(err);
        }
    },

    async toggleVoiceActive(req, res, next) {
        try {
            const voice = await adminService.toggleVoiceActive(req.params.id);
            res.json({ voice });
        } catch (err) {
            next(err);
        }
    },

    // ─── Languages (Admin) ───────────────────────────────────────────
    async listAllLanguages(req, res, next) {
        try {
            const languages = await adminService.listAllLanguages();
            res.json({ languages });
        } catch (err) {
            next(err);
        }
    },
};
