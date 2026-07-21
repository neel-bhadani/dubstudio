import express from 'express';
import { jobController } from '../controllers/job.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { uploadVideo } from '../middlewares/upload.middleware.js';

const router = express.Router();

router.post('/', requireAuth, uploadVideo.single('file'), jobController.uploadJob);
router.get('/', requireAuth, jobController.listJobs);
router.get('/:id', requireAuth, jobController.getJob);
router.put('/:id', requireAuth, jobController.updateJob);
router.delete('/:id', requireAuth, jobController.deleteJob);
router.post('/:id/rerun', requireAuth, jobController.rerunJob);
router.get('/:id/file', jobController.streamFile);
router.get('/:id/voice', jobController.streamVoice);

export default router;
