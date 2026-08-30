import { API_BASE } from '../constants/api';

const authHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
    'Content-Type': 'application/json',
});

const handleRes = async (res) => {
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Request failed');
    return data;
};

export const adminService = {
    async getStats() {
        const res = await fetch(`${API_BASE}/admin/stats`, { headers: authHeaders() });
        return handleRes(res);
    },

    // Users
    async listUsers({ page = 1, limit = 20, search = '' } = {}) {
        const params = new URLSearchParams({ page, limit });
        if (search) params.set('search', search);
        const res = await fetch(`${API_BASE}/admin/users?${params}`, { headers: authHeaders() });
        return handleRes(res);
    },

    async getUser(id) {
        const res = await fetch(`${API_BASE}/admin/users/${id}`, { headers: authHeaders() });
        return handleRes(res);
    },

    async updateUser(id, data) {
        const res = await fetch(`${API_BASE}/admin/users/${id}`, {
            method: 'PUT',
            headers: authHeaders(),
            body: JSON.stringify(data),
        });
        return handleRes(res);
    },

    async toggleUserRole(id) {
        const res = await fetch(`${API_BASE}/admin/users/${id}/role`, {
            method: 'PUT',
            headers: authHeaders(),
        });
        return handleRes(res);
    },

    async resetPassword(id, newPassword) {
        const res = await fetch(`${API_BASE}/admin/users/${id}/reset-password`, {
            method: 'PUT',
            headers: authHeaders(),
            body: JSON.stringify({ newPassword }),
        });
        return handleRes(res);
    },

    async deleteUser(id) {
        const res = await fetch(`${API_BASE}/admin/users/${id}`, {
            method: 'DELETE',
            headers: authHeaders(),
        });
        return handleRes(res);
    },

    // Jobs
    async listJobs({ page = 1, limit = 20, search = '', status = '' } = {}) {
        const params = new URLSearchParams({ page, limit });
        if (search) params.set('search', search);
        if (status && status !== 'all') params.set('status', status);
        const res = await fetch(`${API_BASE}/admin/jobs?${params}`, { headers: authHeaders() });
        return handleRes(res);
    },

    async getJob(id) {
        const res = await fetch(`${API_BASE}/admin/jobs/${id}`, { headers: authHeaders() });
        return handleRes(res);
    },

    async updateJob(id, data) {
        const res = await fetch(`${API_BASE}/admin/jobs/${id}`, {
            method: 'PUT',
            headers: authHeaders(),
            body: JSON.stringify(data),
        });
        return handleRes(res);
    },

    async deleteJob(id) {
        const res = await fetch(`${API_BASE}/admin/jobs/${id}`, {
            method: 'DELETE',
            headers: authHeaders(),
        });
        return handleRes(res);
    },

    // Plans
    async listPlans() {
        const res = await fetch(`${API_BASE}/admin/plans`, { headers: authHeaders() });
        return handleRes(res);
    },

    async createPlan(data) {
        const res = await fetch(`${API_BASE}/admin/plans`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify(data),
        });
        return handleRes(res);
    },

    async updatePlan(id, data) {
        const res = await fetch(`${API_BASE}/admin/plans/${id}`, {
            method: 'PUT',
            headers: authHeaders(),
            body: JSON.stringify(data),
        });
        return handleRes(res);
    },

    async deletePlan(id) {
        const res = await fetch(`${API_BASE}/admin/plans/${id}`, {
            method: 'DELETE',
            headers: authHeaders(),
        });
        return handleRes(res);
    },

    // Subscriptions
    async listSubscriptions({ page = 1, limit = 20 } = {}) {
        const params = new URLSearchParams({ page, limit });
        const res = await fetch(`${API_BASE}/admin/subscriptions?${params}`, { headers: authHeaders() });
        return handleRes(res);
    },

    async updateSubscription(id, data) {
        const res = await fetch(`${API_BASE}/admin/subscriptions/${id}`, {
            method: 'PUT',
            headers: authHeaders(),
            body: JSON.stringify(data),
        });
        return handleRes(res);
    },

    // Invoices
    async listInvoices({ page = 1, limit = 20 } = {}) {
        const params = new URLSearchParams({ page, limit });
        const res = await fetch(`${API_BASE}/admin/invoices?${params}`, { headers: authHeaders() });
        return handleRes(res);
    },

    // Voices
    async listAllVoices() {
        const res = await fetch(`${API_BASE}/admin/voices`, { headers: authHeaders() });
        return handleRes(res);
    },

    async createVoice(data) {
        const res = await fetch(`${API_BASE}/admin/voices`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify(data),
        });
        return handleRes(res);
    },

    async toggleVoiceActive(id) {
        const res = await fetch(`${API_BASE}/admin/voices/${id}/toggle`, {
            method: 'PUT',
            headers: authHeaders(),
        });
        return handleRes(res);
    },

    async deleteVoice(id) {
        const res = await fetch(`${API_BASE}/admin/voices/${id}`, {
            method: 'DELETE',
            headers: authHeaders(),
        });
        return handleRes(res);
    },

    // Languages
    async listAllLanguages() {
        const res = await fetch(`${API_BASE}/admin/languages`, { headers: authHeaders() });
        return handleRes(res);
    },

    // Cache Management
    async clearModelCache() {
        const res = await fetch(`${API_BASE}/admin/cache/clear`, {
            method: 'POST',
            headers: authHeaders(),
        });
        return handleRes(res);
    },
};
