import { API_BASE } from '../constants/api';

const authHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem('token')}`,
});

export const languageService = {
  async listLanguages() {
    const res = await fetch(`${API_BASE}/languages`, { headers: authHeaders() });
    if (!res.ok) throw new Error('Failed to fetch languages');
    const data = await res.json();
    return data.languages;
  },

  async addLanguage({ name, code }) {
    const res = await fetch(`${API_BASE}/languages`, {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, code }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to add language');
    return data.language;
  },

  async setDefaultLanguage(code) {
    const res = await fetch(`${API_BASE}/languages/default`, {
      method: 'PUT',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to set default');
    return data.language;
  },

  async toggleLanguage(code, active) {
    const res = await fetch(`${API_BASE}/languages/${code}`, {
      method: 'PUT',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ active }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to toggle language');
    return data.language;
  },

  async removeLanguage(code) {
    const res = await fetch(`${API_BASE}/languages/${code}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Failed to remove language');
    return data;
  },
};
