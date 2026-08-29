import { API_BASE } from '../constants/api';

const authHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
    'Content-Type': 'application/json',
});

const handleRes = async (res) => {
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
};

export const notificationService = {
    async getNotifications({ page = 1, limit = 20 } = {}) {
        const params = new URLSearchParams({ page, limit });
        const res = await fetch(`${API_BASE}/notifications?${params}`, { headers: authHeaders() });
        return handleRes(res);
    },

    async getUnreadCount() {
        const res = await fetch(`${API_BASE}/notifications/unread-count`, { headers: authHeaders() });
        return handleRes(res);
    },

    async markAsRead(notificationId) {
        const res = await fetch(`${API_BASE}/notifications/${notificationId}/read`, {
            method: 'PUT',
            headers: authHeaders(),
        });
        return handleRes(res);
    },

    async markAllAsRead() {
        const res = await fetch(`${API_BASE}/notifications/read-all`, {
            method: 'PUT',
            headers: authHeaders(),
        });
        return handleRes(res);
    },
};
