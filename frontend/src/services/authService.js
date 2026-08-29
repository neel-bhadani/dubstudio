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

    /** Register a new account. Returns the server message + token. */
    async register(formData) {
        const res = await fetch(`${API_BASE}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(formData),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Something went wrong');
        if (data.token) localStorage.setItem('token', data.token);
        return { message: data.message, user: data.user };
    },

    /** Clear local token. */
    logout() {
        localStorage.removeItem('token');
    },

    /** Request a password reset email. */
    async forgotPassword(email) {
        const res = await fetch(`${API_BASE}/auth/forgot-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Request failed');
        return data.message;
    },

    /** Reset password with token. */
    async resetPassword(token, password) {
        const res = await fetch(`${API_BASE}/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Reset failed');
        return data.message;
    },

    /** Check if a valid token exists locally (fast, no network call). */
    hasToken() {
        return Boolean(localStorage.getItem('token'));
    },

    /** Verify email by URL token (GET request). */
    async verifyEmail(token) {
        const res = await fetch(`${API_BASE}/auth/verify-email?token=${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Verification failed');
        return data.message;
    },

    /** Verify email by 6-digit code. */
    async verifyEmailByCode(email, code) {
        const res = await fetch(`${API_BASE}/auth/verify-email/code`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, code }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Verification failed');
        return data.message;
    },

    /** Resend verification email. */
    async resendVerification(email) {
        const res = await fetch(`${API_BASE}/auth/resend-verification`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Request failed');
        return data.message;
    },
};