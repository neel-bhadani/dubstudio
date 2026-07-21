import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { chatController } from '../controllers/chat.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireAdmin } from '../middlewares/admin.middleware.js';

const chatMediaDir = path.join(process.cwd(), 'uploads', 'chat');
fs.mkdirSync(chatMediaDir, { recursive: true });

const chatStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, chatMediaDir),
    filename: (req, file, cb) => {
        const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
        cb(null, `${unique}${path.extname(file.originalname)}`);
    },
});

const chatUpload = multer({
    storage: chatStorage,
    limits: { fileSize: 50 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowed = [
            'image/jpeg', 'image/png', 'image/gif', 'image/webp',
            'video/mp4', 'video/webm', 'video/quicktime',
        ];
        if (allowed.includes(file.mimetype)) cb(null, true);
        else cb(new Error('Unsupported file type.'));
    },
});

const router = Router();

router.get('/media/:filename', (req, res) => {
    const filePath = path.join(chatMediaDir, req.params.filename);
    if (!fs.existsSync(filePath)) {
        return res.status(404).json({ message: 'File not found.' });
    }
    res.sendFile(filePath);
});

router.use(requireAuth);

router.get('/my', chatController.getUserChats);
router.get('/admin/all', requireAdmin, chatController.getAdminChats);
router.post('/create', chatController.getOrCreateChat);
router.post('/upload', chatUpload.single('file'), chatController.uploadMedia);
router.post('/error-screenshot', chatController.sendErrorScreenshot);

router.get('/:id/messages', chatController.getMessages);
router.post('/:id/messages', chatController.sendMessage);
router.put('/:id/messages/:messageId', chatController.editMessage);
router.delete('/:id/messages/:messageId', chatController.deleteMessage);
router.put('/:id/read', chatController.markAsRead);
router.put('/:id/close', requireAdmin, chatController.closeChat);

export default router;
