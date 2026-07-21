import { Voice } from '../models/Voice.js';

export const voiceService = {
  listVoices(userId) {
    return Voice.find({
      $or: [{ userId: null }, { userId }],
      isActive: true,
    }).sort({ cloned: -1, name: 1 });
  },

  getVoice(id) {
    return Voice.findById(id);
  },

  async createVoice({ name, meta, provider, providerVoiceId, userId }) {
    return Voice.create({
      name,
      meta: meta || '',
      provider: provider || 'elevenlabs',
      providerVoiceId: providerVoiceId || null,
      cloned: true,
      userId,
    });
  },

  async renameVoice(id, userId, name) {
    return Voice.findOneAndUpdate(
      { _id: id, userId },
      { name },
      { new: true }
    );
  },

  async deleteVoice(id, userId) {
    return Voice.findOneAndDelete({ _id: id, userId });
  },
};
