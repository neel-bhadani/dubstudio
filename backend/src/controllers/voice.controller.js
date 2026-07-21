import { voiceService } from '../services/voice.service.js';

export const voiceController = {
  async listVoices(req, res, next) {
    try {
      const voices = await voiceService.listVoices(req.userId);
      res.json({ voices });
    } catch (err) {
      next(err);
    }
  },

  async createVoice(req, res, next) {
    try {
      const { name, meta, provider, providerVoiceId } = req.body;
      if (!name) return res.status(400).json({ message: 'Name is required' });
      const voice = await voiceService.createVoice({
        name, meta, provider, providerVoiceId, userId: req.userId,
      });
      res.status(201).json({ voice });
    } catch (err) {
      next(err);
    }
  },

  async renameVoice(req, res, next) {
    try {
      const { name } = req.body;
      if (!name) return res.status(400).json({ message: 'Name is required' });
      const voice = await voiceService.renameVoice(req.params.id, req.userId, name);
      if (!voice) return res.status(404).json({ message: 'Voice not found' });
      res.json({ voice });
    } catch (err) {
      next(err);
    }
  },

  async deleteVoice(req, res, next) {
    try {
      const voice = await voiceService.deleteVoice(req.params.id, req.userId);
      if (!voice) return res.status(404).json({ message: 'Voice not found' });
      res.json({ message: 'Voice deleted' });
    } catch (err) {
      next(err);
    }
  },
};
