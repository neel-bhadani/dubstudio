import { User } from '../models/User.js';
import { Job } from '../models/Job.js';
import { Plan } from '../models/Plan.js';
import { Subscription } from '../models/Subscription.js';
import { Invoice } from '../models/Invoice.js';
import { Voice } from '../models/Voice.js';
import { Language } from '../models/Language.js';
import { ApiError } from '../errors/ApiError.js';

export const adminService = {
    // ─── Dashboard Stats ─────────────────────────────────────────────
    async getStats() {
        const [
            totalUsers,
            totalJobs,
            totalPlans,
            totalSubscriptions,
            totalInvoices,
            jobsByStatus,
            recentUsers,
            recentJobs,
        ] = await Promise.all([
            User.countDocuments(),
            Job.countDocuments(),
            Plan.countDocuments(),
            Subscription.countDocuments(),
            Invoice.countDocuments(),
            Job.aggregate([
                { $group: { _id: '$status', count: { $sum: 1 } } },
            ]),
            User.find().sort({ createdAt: -1 }).limit(5).select('first_name last_name email role createdAt'),
            Job.find().sort({ createdAt: -1 }).limit(5).select('title status language createdAt userId'),
        ]);

        const statusMap = {};
        jobsByStatus.forEach((s) => { statusMap[s._id] = s.count; });

        const totalRevenue = await Invoice.aggregate([
            { $match: { status: 'paid' } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
        ]);

        return {
            totalUsers,
            totalJobs,
            totalPlans,
            totalSubscriptions,
            totalInvoices,
            totalRevenue: totalRevenue[0]?.total || 0,
            jobsByStatus: statusMap,
            recentUsers,
            recentJobs,
        };
    },

    // ─── User Management ─────────────────────────────────────────────
    async listUsers({ page = 1, limit = 20, search = '' } = {}) {
        const query = {};
        if (search) {
            const regex = new RegExp(search, 'i');
            query.$or = [
                { first_name: regex },
                { last_name: regex },
                { username: regex },
                { email: regex },
            ];
        }

        const [users, total] = await Promise.all([
            User.find(query)
                .select('-password')
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            User.countDocuments(query),
        ]);

        return {
            users,
            total,
            page,
            pages: Math.ceil(total / limit),
        };
    },

    async getUser(userId) {
        const user = await User.findById(userId).select('-password').lean();
        if (!user) throw new ApiError('User not found.', 404);

        const subscription = await Subscription.findOne({ userId }).populate('planId').lean();
        const jobCount = await Job.countDocuments({ userId });
        const invoices = await Invoice.find({ userId }).sort({ issuedAt: -1 }).limit(5).lean();

        return { user, subscription, jobCount, recentInvoices: invoices };
    },

    async updateUser(userId, updates) {
        const allowed = ['first_name', 'last_name', 'username', 'email', 'role'];
        const safeUpdates = {};
        for (const key of allowed) {
            if (updates[key] !== undefined) safeUpdates[key] = updates[key];
        }

        if (Object.keys(safeUpdates).length === 0) {
            throw new ApiError('No valid fields to update.', 400);
        }

        const user = await User.findByIdAndUpdate(userId, safeUpdates, { new: true }).select('-password');
        if (!user) throw new ApiError('User not found.', 404);
        return user;
    },

    async toggleUserRole(userId) {
        const user = await User.findById(userId);
        if (!user) throw new ApiError('User not found.', 404);
        user.role = user.role === 'admin' ? 'user' : 'admin';
        await user.save();
        return user;
    },

    async deleteUser(userId) {
        const user = await User.findByIdAndDelete(userId);
        if (!user) throw new ApiError('User not found.', 404);
        await Promise.all([
            Job.deleteMany({ userId }),
            Subscription.deleteMany({ userId }),
            Invoice.deleteMany({ userId }),
        ]);
        return { message: 'User and associated data deleted.' };
    },

    // ─── Job Management ──────────────────────────────────────────────
    async listJobs({ page = 1, limit = 20, search = '', status = '' } = {}) {
        const query = {};
        if (search) {
            const regex = new RegExp(search, 'i');
            query.$or = [
                { title: regex },
                { showName: regex },
                { originalFilename: regex },
            ];
        }
        if (status && status !== 'all') {
            query.status = status;
        }

        const [jobs, total] = await Promise.all([
            Job.find(query)
                .populate('userId', 'first_name last_name email username')
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            Job.countDocuments(query),
        ]);

        return {
            jobs,
            total,
            page,
            pages: Math.ceil(total / limit),
        };
    },

    async getJob(jobId) {
        const job = await Job.findById(jobId)
            .populate('userId', 'first_name last_name email username')
            .lean();
        if (!job) throw new ApiError('Job not found.', 404);
        return job;
    },

    async updateJob(jobId, updates) {
        const allowed = ['status', 'title', 'showName', 'language', 'voiceProfile'];
        const safeUpdates = {};
        for (const key of allowed) {
            if (updates[key] !== undefined) safeUpdates[key] = updates[key];
        }
        const job = await Job.findByIdAndUpdate(jobId, safeUpdates, { new: true });
        if (!job) throw new ApiError('Job not found.', 404);
        return job;
    },

    async deleteJob(jobId) {
        const job = await Job.findByIdAndDelete(jobId);
        if (!job) throw new ApiError('Job not found.', 404);
        return { message: 'Job deleted.' };
    },

    // ─── Plan Management ─────────────────────────────────────────────
    async listPlans() {
        return Plan.find().sort({ priceMonthly: 1 }).lean();
    },

    async getPlan(planId) {
        const plan = await Plan.findById(planId).lean();
        if (!plan) throw new ApiError('Plan not found.', 404);
        return plan;
    },

    async createPlan(data) {
        const existing = await Plan.findOne({ key: data.key });
        if (existing) throw new ApiError('Plan key already exists.', 409);
        return Plan.create(data);
    },

    async updatePlan(planId, updates) {
        const allowed = ['name', 'key', 'priceMonthly', 'episodesPerMonth', 'showProfilesLimit', 'priorityProcessing', 'teamSeats', 'apiAccess', 'features', 'isActive', 'stripePriceId'];
        const safeUpdates = {};
        for (const key of allowed) {
            if (updates[key] !== undefined) safeUpdates[key] = updates[key];
        }
        const plan = await Plan.findByIdAndUpdate(planId, safeUpdates, { new: true });
        if (!plan) throw new ApiError('Plan not found.', 404);
        return plan;
    },

    async deletePlan(planId) {
        const plan = await Plan.findByIdAndDelete(planId);
        if (!plan) throw new ApiError('Plan not found.', 404);
        return { message: 'Plan deleted.' };
    },

    // ─── Subscription Management ─────────────────────────────────────
    async listSubscriptions({ page = 1, limit = 20 } = {}) {
        const [subs, total] = await Promise.all([
            Subscription.find()
                .populate('userId', 'first_name last_name email username')
                .populate('planId', 'name key priceMonthly')
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            Subscription.countDocuments(),
        ]);

        return {
            subscriptions: subs,
            total,
            page,
            pages: Math.ceil(total / limit),
        };
    },

    async updateSubscription(subId, updates) {
        const allowed = ['status', 'cancelAtPeriodEnd', 'creditsUsedThisCycle', 'creditsLimitThisCycle'];
        const safeUpdates = {};
        for (const key of allowed) {
            if (updates[key] !== undefined) safeUpdates[key] = updates[key];
        }
        const sub = await Subscription.findByIdAndUpdate(subId, safeUpdates, { new: true });
        if (!sub) throw new ApiError('Subscription not found.', 404);
        return sub;
    },

    // ─── Invoice Management ──────────────────────────────────────────
    async listInvoices({ page = 1, limit = 20 } = {}) {
        const [invoices, total] = await Promise.all([
            Invoice.find()
                .populate('userId', 'first_name last_name email username')
                .sort({ issuedAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            Invoice.countDocuments(),
        ]);

        return {
            invoices,
            total,
            page,
            pages: Math.ceil(total / limit),
        };
    },

    // ─── Voice Management (Admin) ────────────────────────────────────
    async listAllVoices() {
        return Voice.find().sort({ userId: 1, name: 1 }).populate('userId', 'email username').lean();
    },

    async adminCreateVoice(data) {
        return Voice.create({
            name: data.name,
            meta: data.meta || '',
            provider: data.provider || 'elevenlabs',
            providerVoiceId: data.providerVoiceId || null,
            cloned: data.cloned || false,
            userId: null,
            isActive: true,
        });
    },

    async adminDeleteVoice(voiceId) {
        const voice = await Voice.findByIdAndDelete(voiceId);
        if (!voice) throw new ApiError('Voice not found.', 404);
        return { message: 'Voice deleted.' };
    },

    async toggleVoiceActive(voiceId) {
        const voice = await Voice.findById(voiceId);
        if (!voice) throw new ApiError('Voice not found.', 404);
        voice.isActive = !voice.isActive;
        await voice.save();
        return voice;
    },

    // ─── Language Management (Admin) ─────────────────────────────────
    async listAllLanguages() {
        return Language.find().sort({ name: 1 }).lean();
    },
};
