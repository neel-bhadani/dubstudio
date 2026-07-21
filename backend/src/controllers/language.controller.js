import { languageService } from '../services/language.service.js';

export const languageController = {
  async listLanguages(req, res, next) {
    try {
      const languages = await languageService.listLanguages();
      res.json({ languages });
    } catch (err) {
      next(err);
    }
  },

  async addLanguage(req, res, next) {
    try {
      const { name, code } = req.body;
      if (!name || !code) return res.status(400).json({ message: 'Name and code are required' });
      const language = await languageService.addLanguage({ name, code: code.toUpperCase() });
      res.status(201).json({ language });
    } catch (err) {
      next(err);
    }
  },

  async setDefault(req, res, next) {
    try {
      const { code } = req.body;
      if (!code) return res.status(400).json({ message: 'Code is required' });
      const language = await languageService.setDefaultLanguage(code.toUpperCase());
      if (!language) return res.status(404).json({ message: 'Language not found' });
      res.json({ language });
    } catch (err) {
      next(err);
    }
  },

  async toggleLanguage(req, res, next) {
    try {
      const { active } = req.body;
      const language = await languageService.toggleLanguage(req.params.code.toUpperCase(), active);
      if (!language) return res.status(404).json({ message: 'Language not found' });
      res.json({ language });
    } catch (err) {
      next(err);
    }
  },

  async removeLanguage(req, res, next) {
    try {
      const language = await languageService.removeLanguage(req.params.code.toUpperCase());
      if (!language) return res.status(404).json({ message: 'Language not found or is default' });
      res.json({ message: 'Language removed' });
    } catch (err) {
      next(err);
    }
  },
};
