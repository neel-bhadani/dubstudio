import mongoose from 'mongoose';

const musicGenerationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  prompt: { type: String, required: true },
  model: { type: String, default: 'musicgen-medium' },
  duration: { type: Number, default: 10 },
  style: { type: String, default: 'none' },
  negativePrompt: { type: String, default: '' },
  status: { type: String, enum: ['queued', 'processing', 'completed', 'failed', 'cancelled'], default: 'queued' },
  progress: { type: Number, default: 0 },
  audioPath: { type: String, default: null },
  audioUrl: { type: String, default: null },
  error: { type: String, default: null },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

musicGenerationSchema.index({ userId: 1, createdAt: -1 });

export const MusicGeneration = mongoose.model('MusicGeneration', musicGenerationSchema);
