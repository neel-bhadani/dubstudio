import { Router } from 'express';
import { voiceController } from '../controllers/voice.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', voiceController.listVoices);
router.post('/', voiceController.createVoice);
router.put('/:id/rename', voiceController.renameVoice);
router.delete('/:id', voiceController.deleteVoice);

export default router;
