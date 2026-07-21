import mongoose from 'mongoose';

const clipSchema = new mongoose.Schema({
  index: Number,
  s3Key: String,
  text: String,
  startSec: Number,
  endSec: Number,
  rank: Number,
}, { _id: false });

const jobSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  showName: { type: String, default: 'Untitled show' },
  title: { type: String, required: true },
  originalFilename: String,
  audioFilePath: String,
  durationSeconds: Number,

  status: {
    type: String,
    enum: ['uploading', 'transcribing', 'processing', 'generating', 'complete', 'failed'],
    default: 'uploading',
  },
  language: { type: String, default: 'en' },
  voiceProfile: String,

  errorMessage: String,

  transcript: { type: mongoose.Schema.Types.Mixed },

  clips: [clipSchema],

  frameAnalysis: { type: mongoose.Schema.Types.Mixed },
  audioSeparation: { type: mongoose.Schema.Types.Mixed },
  speechAnalysis: { type: mongoose.Schema.Types.Mixed },
  characterAnalysis: { type: mongoose.Schema.Types.Mixed },
  voiceCloning: { type: mongoose.Schema.Types.Mixed },

}, { timestamps: true, collection: 'episodes' });

export const Job = mongoose.model('Job', jobSchema, 'episodes');
