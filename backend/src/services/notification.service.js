import Notification from '../models/Notification.js';

export async function createNotification(userId, { type, title, message, link }) {
  return Notification.create({ userId, type, title, message, link });
}

export async function getNotifications(userId, { page = 1, limit = 20 } = {}) {
  const skip = (page - 1) * limit;
  const [notifications, total] = await Promise.all([
    Notification.find({ userId }).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments({ userId }),
  ]);
  return { notifications, total, page, pages: Math.ceil(total / limit) };
}

export async function getUnreadCount(userId) {
  return Notification.countDocuments({ userId, read: false });
}

export async function markAsRead(userId, notificationId) {
  return Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { read: true, readAt: new Date() },
    { new: true }
  );
}

export async function markAllAsRead(userId) {
  return Notification.updateMany(
    { userId, read: false },
    { read: true, readAt: new Date() }
  );
}