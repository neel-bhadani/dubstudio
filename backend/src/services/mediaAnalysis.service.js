import fs from 'fs';
import axios from 'axios';
import FormData from 'form-data';

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://ml-service:8000';
const AUDIO_SERVICE_URL = process.env.AUDIO_SERVICE_URL || 'http://audio-service:8001';
const SPEECH_SERVICE_URL = process.env.SPEECH_SERVICE_URL || 'http://speech-service:8002';
const VOICE_CLONE_SERVICE_URL = process.env.VOICE_CLONE_SERVICE_URL || 'http://voice-clone-service:8004';

export const mediaAnalysisService = {
  async analyzeFrames(filePath, originalName) {
    const form = new FormData();
    form.append('file', fs.createReadStream(filePath), { filename: originalName });
    try {
      const { data } = await axios.post(`${ML_SERVICE_URL}/analyze-frame-full`, form, {
        headers: form.getHeaders(),
        timeout: 300000,
      });
      return data;
    } catch (err) {
      const detail = err.response?.data?.detail || err.message;
      throw new Error(`ml-service: ${detail}`);
    }
  },

  async separateAudio(filePath, originalName) {
    const form = new FormData();
    form.append('file', fs.createReadStream(filePath), { filename: originalName });
    try {
      const { data } = await axios.post(`${AUDIO_SERVICE_URL}/separate`, form, {
        headers: form.getHeaders(),
        timeout: 300000,
      });
      return data;
    } catch (err) {
      const detail = err.response?.data?.detail || err.message;
      throw new Error(`audio-service: ${detail}`);
    }
  },

  async transcribeAndDiarize(vocalsPathOnBackend, originalName) {
    const form = new FormData();
    form.append('file', fs.createReadStream(vocalsPathOnBackend), { filename: originalName });
    try {
      const { data } = await axios.post(`${SPEECH_SERVICE_URL}/transcribe-diarize`, form, {
        headers: form.getHeaders(),
        timeout: 600000,
      });
      return data;
    } catch (err) {
      const detail = err.response?.data?.detail || err.message;
      throw new Error(`speech-service: ${detail}`);
    }
  },

  async detectTrackFaces(filePath, originalName) {
    const form = new FormData();
    form.append('file', fs.createReadStream(filePath), { filename: originalName });
    try {
      const { data } = await axios.post(`${ML_SERVICE_URL}/detect-track-faces`, form, {
        headers: form.getHeaders(),
        timeout: 300000,
      });
      return data;
    } catch (err) {
      const detail = err.response?.data?.detail || err.message;
      throw new Error(`ml-service (faces): ${detail}`);
    }
  },

  async cloneVoice(referenceAudioPath, text, language, outputPath) {
    const form = new FormData();
    form.append('reference_audio', fs.createReadStream(referenceAudioPath));
    form.append('text', text);
    form.append('language', language);

    const response = await axios.post(`${VOICE_CLONE_SERVICE_URL}/clone-voice`, form, {
      headers: form.getHeaders(),
      timeout: 300000,
      responseType: 'arraybuffer',
    });

    const contentType = response.headers['content-type'] || '';
    if (contentType.includes('application/json')) {
      const errorBody = JSON.parse(Buffer.from(response.data).toString('utf-8'));
      throw new Error(`voice-clone-service: ${errorBody.detail || 'unknown error'}`);
    }

    fs.writeFileSync(outputPath, response.data);
    return outputPath;
  },
};
