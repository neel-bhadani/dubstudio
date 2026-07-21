import { API_BASE } from '../constants/api';

const authHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
});

export const authService = {
    /** Verify current token and return the user object, or throw. */
    async me({ signal } = {}) {
        const res = await fetch(`${API_BASE}/auth/me`, { headers: authHeaders(), signal });
        if (!res.ok) throw new Error('Invalid session');
        const data = await res.json();
        return data.user;
    },

    /** Log in with email/username + password. Stores token automatically. */
    async login({ identifier, password }) {
        // console.log(identifier);
        const res = await fetch(`${API_BASE}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Login failed');
        localStorage.setItem('token', data.token);
        return data.user;
    },

    /** Register a new account. Returns the server message. */
    async register(formData) {
        const res = await fetch(`${API_BASE}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(formData),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Something went wrong');
        return data.message;
    },

    /** Clear local token. */
    logout() {
        localStorage.removeItem('token');
    },

    /** Check if a valid token exists locally (fast, no network call). */
    hasToken() {
        return Boolean(localStorage.getItem('token'));
    },
};