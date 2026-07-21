import { API_BASE } from '../constants/api';

const authHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
});

export const videoGeneratorService = {
    /** List all generated videos for the current user. */
    async listVideos() {
        const res = await fetch(`${API_BASE}/video-generations`, { headers: authHeaders() });
        if (!res.ok) throw new Error('Failed to fetch videos');
        const data = await res.json();
        return data.videos;
    },

    /** Get a single generated video by ID. */
    async getVideo(id) {
        const res = await fetch(`${API_BASE}/video-generations/${id}`, { headers: authHeaders() });
        if (!res.ok) throw new Error('Failed to fetch video');
        const data = await res.json();
        return data.video;
    },

    /** Start a new video generation. Returns the created video object. */
    async generate({ prompt, model, aspectRatio, duration, style, negativePrompt }) {
        const res = await fetch(`${API_BASE}/video-generations`, {
            method: 'POST',
            headers: { ...authHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt, model, aspectRatio, duration, style, negativePrompt }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Generation failed');
        return data.video;
    },

    /** Cancel a pending/processing generation. */
    async cancelVideo(id) {
        const res = await fetch(`${API_BASE}/video-generations/${id}/cancel`, {
            method: 'POST',
            headers: authHeaders(),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Cancel failed');
        return data;
    },

    /** Delete a generated video. */
    async deleteVideo(id) {
        const res = await fetch(`${API_BASE}/video-generations/${id}`, {
            method: 'DELETE',
            headers: authHeaders(),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Delete failed');
        return data;
    },

    /** Get the download URL for a completed video. */
    getDownloadUrl(id) {
        return `${API_BASE}/video-generations/${id}/download`;
    },
};
