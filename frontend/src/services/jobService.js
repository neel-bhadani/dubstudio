 import { API_BASE } from '../constants/api';

const authHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
});

export const jobService = {
    async getJob(id) {
        const res = await fetch(`${API_BASE}/jobs/${id}`, { headers: authHeaders() });
        if (!res.ok) throw new Error('Failed to fetch job');
        const data = await res.json();
        return data.job;
    },

    async listJobs() {
        const res = await fetch(`${API_BASE}/jobs`, { headers: authHeaders() });
        if (!res.ok) throw new Error('Failed to fetch jobs');
        const data = await res.json();
        return data.jobs;
    },

    async upload({ file, title, showName, language, voiceProfile }) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('title', title);
        formData.append('showName', showName);
        formData.append('language', language);
        formData.append('voiceProfile', voiceProfile);

        const res = await fetch(`${API_BASE}/jobs`, {
            method: 'POST',
            headers: authHeaders(),
            body: formData,
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Upload failed');
        return data.job;
    },

    async updateJob(id, updates) {
        const res = await fetch(`${API_BASE}/jobs/${id}`, {
            method: 'PUT',
            headers: { ...authHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify(updates),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Update failed');
        return data.job;
    },

    async deleteJob(id) {
        const res = await fetch(`${API_BASE}/jobs/${id}`, {
            method: 'DELETE',
            headers: authHeaders(),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Delete failed');
        return data;
    },

    async rerunJob(id) {
        const res = await fetch(`${API_BASE}/jobs/${id}/rerun`, {
            method: 'POST',
            headers: authHeaders(),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Rerun failed');
        return data.job;
    },
};
