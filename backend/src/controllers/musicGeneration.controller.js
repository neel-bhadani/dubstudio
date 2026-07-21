import { musicGenerationService } from '../services/musicGeneration.service.js';

export const musicGenerationController = {
  async listGenerations(req, res, next) {
    try {
      const generations = await musicGenerationService.listGenerations(req.userId);
      res.json({ generations });
    } catch (err) {
      next(err);
    }
  },

  async getGeneration(req, res, next) {
    try {
      const generation = await musicGenerationService.getGeneration(req.params.id, req.userId);
      if (!generation) return res.status(404).json({ message: 'Generation not found' });
      res.json({ generation });
    } catch (err) {
      next(err);
    }
  },

  async createGeneration(req, res, next) {
    try {
      const { prompt, model, duration, style, negativePrompt } = req.body;
      if (!prompt) return res.status(400).json({ message: 'Prompt is required' });
      const generation = await musicGenerationService.createGeneration({
        userId: req.userId,
        prompt,
        model,
        duration,
        style,
        negativePrompt,
      });
      res.status(201).json({ generation });
    } catch (err) {
      next(err);
    }
  },

  async cancelGeneration(req, res, next) {
    try {
      const generation = await musicGenerationService.cancelGeneration(req.params.id, req.userId);
      if (!generation) return res.status(404).json({ message: 'Generation not found or not cancellable' });
      res.json({ generation });
    } catch (err) {
      next(err);
    }
  },

  async deleteGeneration(req, res, next) {
    try {
      const generation = await musicGenerationService.deleteGeneration(req.params.id, req.userId);
      if (!generation) return res.status(404).json({ message: 'Generation not found' });
      res.json({ message: 'Generation deleted' });
    } catch (err) {
      next(err);
    }
  },
};
