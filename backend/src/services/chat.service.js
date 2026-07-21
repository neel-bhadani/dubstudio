import fs from 'fs';
import path from 'path';
import { Chat } from '../models/Chat.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { ApiError } from '../errors/ApiError.js';

export const chatService = {
    async getOrCreateChat(userId) {
        let chat = await Chat.findOne({
            participants: userId,
            status: 'open',
        }).populate('lastMessage');

        if (!chat) {
            const admins = await User.find({ role: 'admin' }).select('_id');
            const participantIds = [userId, ...admins.map((a) => a._id)];
            chat = await Chat.create({
                participants: participantIds,
                unreadCount: {},
            });
            chat = await Chat.findById(chat._id).populate('lastMessage');
        }

        return chat;
    },

    async getUserChats(userId) {
        const chats = await Chat.find({ participants: userId })
            .populate('lastMessage')
            .sort({ lastMessageAt: -1 })
            .lean();

        const chatDetails = await Promise.all(
            chats.map(async (chat) => {
                const otherParticipants = chat.participants.filter(
                    (p) => p.toString() !== userId.toString()
                );
                const users = await User.find({ _id: { $in: otherParticipants } })
                    .select('first_name last_name username email role')
                    .lean();

                const unread = chat.unreadCount?.get(userId.toString()) || 0;

                return {
                    ...chat,
                    unreadCount: unread,
                    otherUsers: users,
                };
            })
        );

        return chatDetails;
    },

    async getAdminChats() {
        const chats = await Chat.find({ status: 'open' })
            .populate('lastMessage')
            .sort({ lastMessageAt: -1 })
            .lean();

        const chatDetails = await Promise.all(
            chats.map(async (chat) => {
                const users = await User.find({ _id: { $in: chat.participants }, role: 'user' })
                    .select('first_name last_name username email')
                    .lean();

                const totalUnread = Object.values(chat.unreadCount || {}).reduce((a, b) => a + b, 0);

                return {
                    ...chat,
                    unreadCount: totalUnread,
                    user: users[0] || null,
                };
            })
        );

        return chatDetails;
    },

    async getMessages(chatId, userId, { page = 1, limit = 50 } = {}) {
        const chat = await Chat.findById(chatId);
        if (!chat) throw new ApiError('Chat not found.', 404);
        if (!chat.participants.includes(userId)) throw new ApiError('Access denied.', 403);

        const [messages, total] = await Promise.all([
            Message.find({ chatId })
                .populate('sender', 'first_name last_name username email role')
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            Message.countDocuments({ chatId }),
        ]);

        return {
            messages: messages.reverse(),
            total,
            page,
            pages: Math.ceil(total / limit),
        };
    },

    async sendMessage({ chatId, senderId, type, content, mediaUrl, mediaType, screenshotData, errorContext }) {
        const chat = await Chat.findById(chatId);
        if (!chat) throw new ApiError('Chat not found.', 404);
        if (!chat.participants.includes(senderId)) throw new ApiError('Access denied.', 403);

        const message = await Message.create({
            chatId,
            sender: senderId,
            type: type || 'text',
            content: content || '',
            mediaUrl: mediaUrl || null,
            mediaType: mediaType || null,
            screenshotData: screenshotData || null,
            errorContext: errorContext || null,
            readBy: [senderId],
        });

        chat.lastMessage = message._id;
        chat.lastMessageAt = new Date();

        chat.participants.forEach((pId) => {
            if (pId.toString() !== senderId.toString()) {
                const key = pId.toString();
                const current = chat.unreadCount?.get(key) || 0;
                chat.unreadCount.set(key, current + 1);
            }
        });

        await chat.save();

        const populated = await Message.findById(message._id)
            .populate('sender', 'first_name last_name username email role')
            .lean();

        return { message: populated, chat };
    },

    async markAsRead(chatId, userId) {
        await Message.updateMany(
            { chatId, readBy: { $ne: userId } },
            { $addToSet: { readBy: userId } }
        );

        const chat = await Chat.findById(chatId);
        if (chat) {
            chat.unreadCount.set(userId.toString(), 0);
            await chat.save();
        }

        return { success: true };
    },

    async closeChat(chatId) {
        const chat = await Chat.findByIdAndUpdate(
            chatId,
            { status: 'closed' },
            { new: true }
        );
        if (!chat) throw new ApiError('Chat not found.', 404);
        return chat;
    },

    async editMessage(messageId, userId, newContent) {
        const message = await Message.findById(messageId);
        if (!message) throw new ApiError('Message not found.', 404);
        if (message.sender.toString() !== userId.toString()) throw new ApiError('Not authorized.', 403);
        if (message.deleted) throw new ApiError('Cannot edit a deleted message.', 400);

        message.content = newContent;
        message.edited = true;
        message.editedAt = new Date();
        await message.save();

        const populated = await Message.findById(message._id)
            .populate('sender', 'first_name last_name username email role')
            .lean();

        return populated;
    },

    async deleteMessage(messageId, userId, userRole) {
        const message = await Message.findById(messageId);
        if (!message) throw new ApiError('Message not found.', 404);
        if (message.sender.toString() !== userId.toString() && userRole !== 'admin') {
            throw new ApiError('Not authorized.', 403);
        }
        if (message.deleted) throw new ApiError('Message already deleted.', 400);

        message.deleted = true;
        message.deletedAt = new Date();
        message.content = '';
        message.mediaUrl = null;
        message.mediaType = null;
        message.screenshotData = null;
        message.errorContext = null;
        await message.save();

        const populated = await Message.findById(message._id)
            .populate('sender', 'first_name last_name username email role')
            .lean();

        return populated;
    },

    async sendErrorScreenshot({ userId, screenshotData, errorContext, pageUrl }) {
        const chat = await this.getOrCreateChat(userId);

        const message = await Message.create({
            chatId: chat._id,
            sender: userId,
            type: 'screenshot',
            content: `Auto-captured error screenshot${errorContext ? ': ' + errorContext : ''}`,
            screenshotData,
            errorContext: errorContext || null,
            readBy: [userId],
        });

        chat.lastMessage = message._id;
        chat.lastMessageAt = new Date();

        const admins = chat.participants.filter((p) => p.toString() !== userId.toString());
        admins.forEach((adminId) => {
            const key = adminId.toString();
            const current = chat.unreadCount?.get(key) || 0;
            chat.unreadCount.set(key, current + 1);
        });

        await chat.save();

        const populated = await Message.findById(message._id)
            .populate('sender', 'first_name last_name username email role')
            .lean();

        return { message: populated, chat };
    },
};
