import {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
} from '../services/notification.service.js';

export async function listNotifications(req, res) {
  try {
    const { page = 1, limit = 20 } = req.query;
    const result = await getNotifications(req.userId, { page: Number(page), limit: Number(limit) });
    res.json(result);
  } catch (err) {
    console.error('List notifications error:', err);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
}

export async function getUnreadNotificationsCount(req, res) {
  try {
    const count = await getUnreadCount(req.userId);
    res.json({ count });
  } catch (err) {
    console.error('Unread count error:', err);
    res.status(500).json({ error: 'Failed to fetch unread count' });
  }
}

export async function markNotificationAsRead(req, res) {
  try {
    const notification = await markAsRead(req.userId, req.params.id);
    if (!notification) return res.status(404).json({ error: 'Notification not found' });
    res.json(notification);
  } catch (err) {
    console.error('Mark read error:', err);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
}

export async function markAllNotificationsAsRead(req, res) {
  try {
    await markAllAsRead(req.userId);
    res.json({ success: true });
  } catch (err) {
    console.error('Mark all read error:', err);
    res.status(500).json({ error: 'Failed to mark all as read' });
  }
}