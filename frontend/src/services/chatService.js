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

export const chatService = {
    async getOrCreateChat() {
        const res = await fetch(`${API_BASE}/chat/create`, {
            method: 'POST',
            headers: authHeaders(),
        });
        return handleRes(res);
    },

    async getMyChats() {
        const res = await fetch(`${API_BASE}/chat/my`, { headers: authHeaders() });
        return handleRes(res);
    },

    async getAdminChats() {
        const res = await fetch(`${API_BASE}/chat/admin/all`, { headers: authHeaders() });
        return handleRes(res);
    },

    async getMessages(chatId, { page = 1, limit = 50 } = {}) {
        const params = new URLSearchParams({ page, limit });
        const res = await fetch(`${API_BASE}/chat/${chatId}/messages?${params}`, {
            headers: authHeaders(),
        });
        return handleRes(res);
    },

    async sendMessage(chatId, { type, content, mediaUrl, mediaType, screenshotData, errorContext }) {
        const res = await fetch(`${API_BASE}/chat/${chatId}/messages`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ type, content, mediaUrl, mediaType, screenshotData, errorContext }),
        });
        return handleRes(res);
    },

    async markAsRead(chatId) {
        const res = await fetch(`${API_BASE}/chat/${chatId}/read`, {
            method: 'PUT',
            headers: authHeaders(),
        });
        return handleRes(res);
    },

    async closeChat(chatId) {
        const res = await fetch(`${API_BASE}/chat/${chatId}/close`, {
            method: 'PUT',
            headers: authHeaders(),
        });
        return handleRes(res);
    },

    async uploadMedia(file) {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch(`${API_BASE}/chat/upload`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
            body: formData,
        });
        return handleRes(res);
    },

    async sendErrorScreenshot({ screenshotData, errorContext, pageUrl }) {
        const res = await fetch(`${API_BASE}/chat/error-screenshot`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ screenshotData, errorContext, pageUrl }),
        });
        return handleRes(res);
    },

    async editMessage(chatId, messageId, content) {
        const res = await fetch(`${API_BASE}/chat/${chatId}/messages/${messageId}`, {
            method: 'PUT',
            headers: authHeaders(),
            body: JSON.stringify({ content }),
        });
        return handleRes(res);
    },

    async deleteMessage(chatId, messageId) {
        const res = await fetch(`${API_BASE}/chat/${chatId}/messages/${messageId}`, {
            method: 'DELETE',
            headers: authHeaders(),
        });
        return handleRes(res);
    },
};
