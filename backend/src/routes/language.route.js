import { Router } from 'express';
import { languageController } from '../controllers/language.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', languageController.listLanguages);
router.post('/', languageController.addLanguage);
router.put('/default', languageController.setDefault);
router.put('/:code', languageController.toggleLanguage);
router.delete('/:code', languageController.removeLanguage);

export default router;
