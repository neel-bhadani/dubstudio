import { Language } from '../models/Language.js';

export const languageService = {
  listLanguages() {
    return Language.find({ active: true }).sort({ name: 1 });
  },

  async addLanguage({ name, code }) {
    return Language.findOneAndUpdate(
      { code },
      { name, code, active: true },
      { upsert: true, new: true }
    );
  },

  async setDefaultLanguage(code) {
    await Language.updateMany({}, { isDefault: false });
    return Language.findOneAndUpdate(
      { code },
      { isDefault: true },
      { new: true }
    );
  },

  async toggleLanguage(code, active) {
    return Language.findOneAndUpdate(
      { code },
      { active },
      { new: true }
    );
  },

  async removeLanguage(code) {
    return Language.findOneAndDelete({ code, isDefault: false });
  },
};
