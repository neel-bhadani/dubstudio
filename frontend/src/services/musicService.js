import { API_BASE } from '../constants/api';

const authHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
});

export const musicService = {
    async listGenerations() {
        const res = await fetch(`${API_BASE}/music-generations`, { headers: authHeaders() });
        if (!res.ok) throw new Error('Failed to fetch generations');
        const data = await res.json();
        return data.generations;
    },

    async getGeneration(id) {
        const res = await fetch(`${API_BASE}/music-generations/${id}`, { headers: authHeaders() });
        if (!res.ok) throw new Error('Failed to fetch generation');
        const data = await res.json();
        return data.generation;
    },

    async generate({ prompt, model, duration, style, negativePrompt }) {
        const res = await fetch(`${API_BASE}/music-generations`, {
            method: 'POST',
            headers: { ...authHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt, model, duration, style, negativePrompt }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Generation failed');
        return data.generation;
    },

    async cancelGeneration(id) {
        const res = await fetch(`${API_BASE}/music-generations/${id}/cancel`, {
            method: 'POST',
            headers: authHeaders(),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Cancel failed');
        return data;
    },

    async deleteGeneration(id) {
        const res = await fetch(`${API_BASE}/music-generations/${id}`, {
            method: 'DELETE',
            headers: authHeaders(),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Delete failed');
        return data;
    },

    getDownloadUrl(id) {
        return `${API_BASE}/music-generations/${id}/download`;
    },
};
