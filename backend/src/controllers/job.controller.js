import path from 'path';
import { jobService } from '../services/job.service.js';
import { verifyBearerToken } from '../middlewares/auth.middleware.js';
import { streamFileWithRange } from '../utils/streamRange.js';

const MIME_MAP = {
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.ogg': 'video/ogg',
  '.mov': 'video/quicktime', '.mkv': 'video/x-matroska', '.avi': 'video/x-msvideo',
};

export const jobController = {
  uploadJob: async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
      }

      const { title, showName, language, voiceProfile } = req.body;

      const job = await jobService.createJob({
        userId: req.userId,
        file: req.file,
        title,
        showName,
        language,
        voiceProfile,
      });

      res.status(201).json({ job });
    } catch (err) {
      next(err);
    }
  },

  getJob: async (req, res, next) => {
    try {
      const job = await jobService.getJobById(req.params.id, req.userId);
      if (!job) return res.status(404).json({ message: 'Job not found' });
      res.json({ job });
    } catch (err) {
      next(err);
    }
  },

  listJobs: async (req, res, next) => {
    try {
      const jobs = await jobService.listJobs(req.userId);
      res.json({ jobs });
    } catch (err) {
      next(err);
    }
  },

  updateJob: async (req, res, next) => {
    try {
      const { title, showName, language, voiceProfile } = req.body;
      const updates = {};
      if (title !== undefined) updates.title = title;
      if (showName !== undefined) updates.showName = showName;
      if (language !== undefined) updates.language = language;
      if (voiceProfile !== undefined) updates.voiceProfile = voiceProfile;

      const job = await jobService.updateJob(req.params.id, req.userId, updates);
      if (!job) return res.status(404).json({ message: 'Job not found' });
      res.json({ job });
    } catch (err) {
      next(err);
    }
  },

  deleteJob: async (req, res, next) => {
    try {
      const job = await jobService.deleteJob(req.params.id, req.userId);
      if (!job) return res.status(404).json({ message: 'Job not found' });
      res.json({ message: 'Job deleted' });
    } catch (err) {
      next(err);
    }
  },

  rerunJob: async (req, res, next) => {
    try {
      const result = await jobService.rerunJob(req.params.id, req.userId);
      if (!result) return res.status(404).json({ message: 'Job not found' });
      if (result.error === 'file_missing') return res.status(400).json({ message: 'Original file no longer exists on disk' });
      if (result.error === 'already_processing') return res.status(409).json({ message: 'Job is already processing' });
      res.json({ job: result });
    } catch (err) {
      next(err);
    }
  },

  streamFile: async (req, res, next) => {
    try {
      const userId = verifyBearerToken(req);
      if (!userId) return res.status(401).json({ message: 'Unauthorized' });
      const job = await jobService.getJobById(req.params.id, userId);
      if (!job?.audioFilePath) return res.status(404).json({ message: 'File not found' });
      const contentType = MIME_MAP[path.extname(job.audioFilePath).toLowerCase()] || 'application/octet-stream';
      streamFileWithRange(req, res, job.audioFilePath, contentType);
    } catch (err) { next(err); }
  },

  streamVoice: async (req, res, next) => {
    try {
      const userId = verifyBearerToken(req);
      if (!userId) return res.status(401).json({ message: 'Unauthorized' });
      const job = await jobService.getJobById(req.params.id, userId);
      if (!job?.voiceCloning?.output_path) return res.status(404).json({ message: 'Cloned voice not found' });
      streamFileWithRange(req, res, job.voiceCloning.output_path, 'audio/wav');
    } catch (err) { next(err); }
  },
};
