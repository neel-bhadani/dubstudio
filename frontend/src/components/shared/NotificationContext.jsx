import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { getSocket } from '../../services/socketService';
import { notificationService } from '../../services/notificationService';
import NotificationModal from './NotificationModal';

const NotificationContext = createContext(null);

export function useNotifications() {
    return useContext(NotificationContext);
}

export function NotificationProvider({ children }) {
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(true);
    const [loading, setLoading] = useState(false);
    const [activeNotification, setActiveNotification] = useState(null);
    const pollRef = useRef(null);

    const refreshUnreadCount = useCallback(async () => {
        if (!localStorage.getItem('token')) return;
        try {
            const { count } = await notificationService.getUnreadCount();
            setUnreadCount(count);
        } catch { /* ignore */ }
    }, []);

    const fetchNotifications = useCallback(async ({ page: p = 1, append = false } = {}) => {
        if (!localStorage.getItem('token')) return;
        setLoading(true);
        try {
            const data = await notificationService.getNotifications({ page: p, limit: 15 });
            setNotifications(prev => append ? [...prev, ...data.notifications] : data.notifications);
            setHasMore(p < data.pages);
            setPage(p);
        } catch { /* ignore */ }
        setLoading(false);
    }, []);

    const loadMore = useCallback(() => {
        if (!loading && hasMore) {
            fetchNotifications({ page: page + 1, append: true });
        }
    }, [loading, hasMore, page, fetchNotifications]);

    const markAsRead = useCallback(async (id) => {
        await notificationService.markAsRead(id);
        setNotifications(prev => prev.filter(n => n._id !== id));
        setUnreadCount(prev => Math.max(0, prev - 1));
    }, []);

    const markAllAsRead = useCallback(async () => {
        await notificationService.markAllAsRead();
        setNotifications(prev => prev.map(n => ({ ...n, read: true, readAt: new Date().toISOString() })));
        setUnreadCount(0);
    }, []);

    const dismissNotification = useCallback(() => {
        setActiveNotification(null);
    }, []);

    const markActiveAsRead = useCallback((notification) => {
        if (notification?._id) markAsRead(notification._id);
    }, [markAsRead]);

    useEffect(() => {
        refreshUnreadCount();
        pollRef.current = setInterval(refreshUnreadCount, 30000);
        return () => clearInterval(pollRef.current);
    }, [refreshUnreadCount]);

    useEffect(() => {
        if (!localStorage.getItem('token')) return;
        const socket = getSocket();
        if (!socket) return;

        const handleNewNotification = (notification) => {
            refreshUnreadCount();
            setNotifications(prev => [notification, ...prev]);
            setActiveNotification(notification);
        };

        socket.on('new-notification', handleNewNotification);
        return () => {
            socket.off('new-notification', handleNewNotification);
        };
    }, [refreshUnreadCount]);

    const value = {
        notifications,
        unreadCount,
        loading,
        hasMore,
        fetchNotifications,
        loadMore,
        markAsRead,
        markAllAsRead,
        refreshUnreadCount,
    };

    return (
        <NotificationContext.Provider value={value}>
            {children}
            <NotificationModal
                notification={activeNotification}
                onDismiss={dismissNotification}
                onMarkRead={markActiveAsRead}
            />
        </NotificationContext.Provider>
    );
}
