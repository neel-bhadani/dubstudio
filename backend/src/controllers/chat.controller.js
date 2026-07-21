import { chatService } from '../services/chat.service.js';
import { User } from '../models/User.js';
import { Chat } from '../models/Chat.js';
import { createNotification } from '../services/notification.service.js';

export const chatController = {
    async getOrCreateChat(req, res, next) {
        try {
            const chat = await chatService.getOrCreateChat(req.userId);
            res.json({ chat });
        } catch (err) {
            next(err);
        }
    },

    async getUserChats(req, res, next) {
        try {
            const chats = await chatService.getUserChats(req.userId);
            res.json({ chats });
        } catch (err) {
            next(err);
        }
    },

    async getAdminChats(req, res, next) {
        try {
            const chats = await chatService.getAdminChats();
            res.json({ chats });
        } catch (err) {
            next(err);
        }
    },

    async getMessages(req, res, next) {
        try {
            const { page, limit } = req.query;
            const result = await chatService.getMessages(req.params.id, req.userId, {
                page: parseInt(page) || 1,
                limit: parseInt(limit) || 50,
            });
            res.json(result);
        } catch (err) {
            next(err);
        }
    },

    async sendMessage(req, res, next) {
        try {
            const { type, content, mediaUrl, mediaType, screenshotData, errorContext } = req.body;
            const result = await chatService.sendMessage({
                chatId: req.params.id,
                senderId: req.userId,
                type: type || 'text',
                content: content || '',
                mediaUrl,
                mediaType,
                screenshotData,
                errorContext,
            });

            if (req.io) {
                req.io.to(`chat:${req.params.id}`).emit('new-message', result.message);
            }

            try {
                const chat = await Chat.findById(req.params.id).select('participants').lean();
                if (chat) {
                    const sender = await User.findById(req.userId).select('firstName lastName').lean();
                    const senderName = sender ? `${sender.firstName} ${sender.lastName}` : 'Someone';
                    const preview = (content || '').length > 80 ? (content || '').slice(0, 80) + '...' : (content || 'Sent a message');
                    const recipients = chat.participants.filter(p => p.toString() !== req.userId);
                    await Promise.all(recipients.map(uid =>
                        createNotification(uid, {
                            type: 'message',
                            title: `New message from ${senderName}`,
                            message: preview,
                            link: '/chat',
                        })
                    ));
                    if (req.io && recipients.length > 0) {
                        req.io.to('notifications').emit('new-notification', { userIds: recipients.map(String) });
                    }
                }
            } catch (notifErr) {
                console.error('Failed to create chat notification:', notifErr);
            }

            res.status(201).json(result);
        } catch (err) {
            next(err);
        }
    },

    async markAsRead(req, res, next) {
        try {
            await chatService.markAsRead(req.params.id, req.userId);
            res.json({ success: true });
        } catch (err) {
            next(err);
        }
    },

    async closeChat(req, res, next) {
        try {
            const chat = await chatService.closeChat(req.params.id);
            res.json({ chat });
        } catch (err) {
            next(err);
        }
    },

    async editMessage(req, res, next) {
        try {
            const { content } = req.body;
            if (!content || !content.trim()) {
                return res.status(400).json({ message: 'Content is required.' });
            }
            const message = await chatService.editMessage(req.params.messageId, req.userId, content.trim());

            if (req.io) {
                req.io.to(`chat:${req.params.id}`).emit('message-edited', message);
            }

            res.json({ message });
        } catch (err) {
            next(err);
        }
    },

    async deleteMessage(req, res, next) {
        try {
            const user = await User.findById(req.userId).select('role').lean();
            const role = user?.role || 'user';
            const message = await chatService.deleteMessage(req.params.messageId, req.userId, role);

            if (req.io) {
                req.io.to(`chat:${req.params.id}`).emit('message-deleted', message);
            }

            res.json({ message });
        } catch (err) {
            next(err);
        }
    },

    async sendErrorScreenshot(req, res, next) {
        try {
            const { screenshotData, errorContext, pageUrl } = req.body;
            if (!screenshotData) {
                return res.status(400).json({ message: 'screenshotData is required.' });
            }
            const result = await chatService.sendErrorScreenshot({
                userId: req.userId,
                screenshotData,
                errorContext,
                pageUrl,
            });

            if (req.io) {
                req.io.to(`chat:${result.chat._id}`).emit('new-message', result.message);
            }

            res.status(201).json(result);
        } catch (err) {
            next(err);
        }
    },

    async uploadMedia(req, res, next) {
        try {
            if (!req.file) {
                return res.status(400).json({ message: 'No file uploaded.' });
            }
            const mediaUrl = `/api/chat/media/${req.file.filename}`;
            const mediaType = req.file.mimetype;
            res.json({ mediaUrl, mediaType });
        } catch (err) {
            next(err);
        }
    },
};
