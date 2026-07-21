import mongoose from 'mongoose';

const voiceSchema = new mongoose.Schema({
  name: { type: String, required: true },
  meta: { type: String, default: '' },
  provider: { type: String, default: 'elevenlabs' },
  providerVoiceId: { type: String, default: null },
  cloned: { type: Boolean, default: false },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  samplePath: { type: String, default: null },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

voiceSchema.index({ userId: 1 });

export const Voice = mongoose.model('Voice', voiceSchema);
