const required = ['JWT_SECRET', 'MONGO_URI'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  throw new Error(`Missing required env vars: ${missing.join(', ')}`);
}

export const env = {
  port: process.env.PORT || 5000,
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mlServiceUrl: process.env.ML_SERVICE_URL || 'http://ml-service:8000',
  audioServiceUrl: process.env.AUDIO_SERVICE_URL || 'http://audio-service:8001',
  speechServiceUrl: process.env.SPEECH_SERVICE_URL || 'http://speech-service:8002',
  translationServiceUrl: process.env.TRANSLATION_SERVICE_URL || 'http://translation-service:8003',
  voiceCloneServiceUrl: process.env.VOICE_CLONE_SERVICE_URL || 'http://voice-clone-service:8004',
  lipsyncServiceUrl: process.env.LIPSYNC_SERVICE_URL || 'http://lipsync-service:8005',
};
