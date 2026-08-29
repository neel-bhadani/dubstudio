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

    /**
     * URL for one of a job's artifacts.
     *
     * The token rides in the query string because <audio> and <video> cannot
     * send an Authorization header — the API's Extract() accepts either.
     * `output` is the finished dub, which has its own route; everything else
     * is an intermediate the pipeline left behind.
     */
    artifactUrl(id, name) {
        const token = localStorage.getItem('token') || '';
        const path = name === 'output' ? 'output' : `artifacts/${name}`;
        return `${API_BASE}/jobs/${id}/${path}?token=${encodeURIComponent(token)}`;
    },

    /**
     * Fetch a JSON artifact (transcript, translation).
     *
     * A stage that has not run yet answers 404, which is not an error worth
     * surfacing — it just means "nothing here yet" — so it returns null.
     */
    async getArtifact(id, name) {
        const res = await fetch(`${API_BASE}/jobs/${id}/artifacts/${name}`, {
            headers: authHeaders(),
        });
        if (res.status === 404) return null;
        if (!res.ok) throw new Error('Failed to fetch artifact');
        return res.json();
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
