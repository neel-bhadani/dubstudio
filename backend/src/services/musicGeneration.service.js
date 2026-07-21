import { MusicGeneration } from '../models/MusicGeneration.js';

export const musicGenerationService = {
  async listGenerations(userId) {
    return MusicGeneration.find({ userId }).sort({ createdAt: -1 });
  },

  async getGeneration(id, userId) {
    return MusicGeneration.findOne({ _id: id, userId });
  },

  async createGeneration({ userId, prompt, model, duration, style, negativePrompt }) {
    return MusicGeneration.create({
      userId,
      prompt,
      model,
      duration,
      style,
      negativePrompt,
      status: 'queued',
    });
  },

  async updateStatus(id, status, extra = {}) {
    return MusicGeneration.findByIdAndUpdate(id, { status, ...extra }, { new: true });
  },

  async cancelGeneration(id, userId) {
    return MusicGeneration.findOneAndUpdate(
      { _id: id, userId, status: { $in: ['queued', 'processing'] } },
      { status: 'cancelled' },
      { new: true },
    );
  },

  async deleteGeneration(id, userId) {
    return MusicGeneration.findOneAndDelete({ _id: id, userId });
  },
};
