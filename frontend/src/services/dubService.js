import { API_BASE } from '../constants/api';

const authHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
});

/**
 * The audio dubbing module.
 *
 * One upload fans out into one job per target language, and each job is polled
 * and downloaded on its own — so everything below takes or returns a single
 * job id except the upload itself.
 */
export const dubService = {
    /** Queue one dub per language. Resolves to [{ job, queuePosition }, …]. */
    async uploadAudio({ file, title, languages, voiceProfile }) {
        const formData = new FormData();
        formData.append('file', file);
        if (title) formData.append('title', title);
        if (voiceProfile) formData.append('voiceProfile', voiceProfile);
        // Repeated fields rather than a joined string: the API accepts both,
        // and this one can't be broken by a language code containing a comma.
        languages.forEach((code) => formData.append('languages', code));

        const res = await fetch(`${API_BASE}/dub/audio`, {
            method: 'POST',
            headers: authHeaders(),
            body: formData,
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Upload failed');
        return data.dubs;
    },

    /** Poll one job. Narrow by design — the full document is at /api/jobs/{id}. */
    async getStatus(jobId) {
        const res = await fetch(`${API_BASE}/dub/status/${jobId}`, {
            headers: authHeaders(),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Failed to fetch status');
        return data;
    },

    /**
     * URL that saves the dub to disk, named after the job.
     *
     * The token rides in the query string because a plain link cannot send an
     * Authorization header — the API's Extract() accepts either.
     */
    downloadUrl(jobId) {
        const token = localStorage.getItem('token') || '';
        return `${API_BASE}/dub/download/${jobId}?token=${encodeURIComponent(token)}`;
    },

    /**
     * URL for the in-page player. Deliberately not the download URL: that one
     * answers with Content-Disposition: attachment, which is the wrong thing
     * to hand an <audio> element.
     */
    playbackUrl(jobId) {
        const token = localStorage.getItem('token') || '';
        return `${API_BASE}/jobs/${jobId}/output?token=${encodeURIComponent(token)}`;
    },
};
