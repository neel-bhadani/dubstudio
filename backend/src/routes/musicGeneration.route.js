import { Router } from 'express';
import { musicGenerationController } from '../controllers/musicGeneration.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', musicGenerationController.listGenerations);
router.get('/:id', musicGenerationController.getGeneration);
router.post('/', musicGenerationController.createGeneration);
router.post('/:id/cancel', musicGenerationController.cancelGeneration);
router.delete('/:id', musicGenerationController.deleteGeneration);

export default router;
