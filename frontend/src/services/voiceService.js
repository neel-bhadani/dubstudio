import { API_BASE } from '../constants/api';

const authHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem('token')}`,
});

export const voiceService = {
  async listVoices() {
    const res = await fetch(`${API_BASE}/voices`, { headers: authHeaders() });
    if (!res.ok) throw new Error('Failed to fetch voices');
    const data = await res.json();
    return data.voices;
  },

  async createVoice({ name, meta, provider, providerVoiceId }) {
    const res = await fetch(`${API_BASE}/voices`, {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, meta, provider, providerVoiceId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to create voice');
    return data.voice;
  },

  async renameVoice(id, name) {
    const res = await fetch(`${API_BASE}/voices/${id}/rename`, {
      method: 'PUT',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to rename voice');
    return data.voice;
  },

  async deleteVoice(id) {
    const res = await fetch(`${API_BASE}/voices/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Failed to delete voice');
    return data;
  },
};
