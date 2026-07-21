import fs from 'fs';
import { Job } from '../models/Job.js';
import { mediaAnalysisService } from './mediaAnalysis.service.js';
import { createNotification } from './notification.service.js';

function toBackendPath(audioServicePath) {
  return audioServicePath.replace('/app/output', '/app/audio-output');
}

export const jobService = {
  createJob: async ({ userId, file, title, showName, language, voiceProfile }) => {
    const job = await Job.create({
      userId,
      title: title || file.originalname.replace(/\.[^/.]+$/, ''),
      showName: showName || '',
      originalFilename: file.originalname,
      audioFilePath: file.path,
      language: language || 'en',
      voiceProfile: voiceProfile || 'auto',
      status: 'processing',
      durationSeconds: 0,
    });

    (async () => {
      const updates = { status: 'complete' };

      try {
        updates.frameAnalysis = await mediaAnalysisService.analyzeFrames(file.path, file.originalname);
      } catch (err) {
        console.error(`Frame analysis failed for job ${job._id}:`, err.message);
        updates.frameAnalysis = { error: err.message };
      }

      try {
        updates.audioSeparation = await mediaAnalysisService.separateAudio(file.path, file.originalname);
      } catch (err) {
        console.error(`Audio separation failed for job ${job._id}:`, err.message);
        updates.audioSeparation = { error: err.message };
      }

      try {
        if (updates.audioSeparation?.vocals_path) {
          const backendVocalsPath = toBackendPath(updates.audioSeparation.vocals_path);
          updates.speechAnalysis = await mediaAnalysisService.transcribeAndDiarize(
            backendVocalsPath,
            'vocals.wav'
          );
        } else {
          updates.speechAnalysis = { error: 'no_vocals_available' };
        }
      } catch (err) {
        console.error(`Speech analysis failed for job ${job._id}:`, err.message);
        updates.speechAnalysis = { error: err.message };
      }

      const SUPPORTED_VOICE_LANGUAGES = ['EN', 'ES', 'FR', 'ZH', 'JP', 'KR'];

      try {
        updates.characterAnalysis = await mediaAnalysisService.detectTrackFaces(file.path, file.originalname);
      } catch (err) {
        console.error(`Character detection failed for job ${job._id}:`, err.message);
        updates.characterAnalysis = { error: err.message };
      }

      try {
        const targetLang = (language || 'en').toUpperCase();
        const hasSpeechSegments = updates.speechAnalysis?.segments?.length > 0;
        const hasVocalsPath = updates.audioSeparation?.vocals_path;

        if (!SUPPORTED_VOICE_LANGUAGES.includes(targetLang)) {
          updates.voiceCloning = {
            skipped: true,
            reason: `voice_clone_unsupported_language:${targetLang}`,
          };
        } else if (!hasSpeechSegments || !hasVocalsPath) {
          updates.voiceCloning = { error: 'missing_transcription_or_reference_audio' };
        } else {
          const backendVocalsPath = toBackendPath(updates.audioSeparation.vocals_path);
          const combinedText = updates.speechAnalysis.segments
            .map((s) => s.text || s.transcript)
            .filter(Boolean)
            .join(' ');

          const outputPath = `${file.path}.cloned.wav`;
          await mediaAnalysisService.cloneVoice(backendVocalsPath, combinedText, targetLang, outputPath);
          updates.voiceCloning = { output_path: outputPath, language: targetLang };
        }
      } catch (err) {
        console.error(`Voice cloning failed for job ${job._id}:`, err.message);
        updates.voiceCloning = { error: err.message };
      }

      await Job.findByIdAndUpdate(job._id, updates);
      console.log(`Media analysis complete for job ${job._id}`);

      try {
        await createNotification(job.userId, {
          type: 'job',
          title: 'Job analysis complete',
          message: `Your job "${job.title}" has finished processing.`,
          link: `/job/${job._id}`,
        });
      } catch (notifErr) {
        console.error('Failed to create job notification:', notifErr);
      }
    })();

    return job;
  },

  getJobById: (id, userId) => Job.findOne({ _id: id, userId }),

  listJobs: (userId) => Job.find({ userId }).sort({ createdAt: -1 }),

  updateJob: (id, userId, updates) =>
    Job.findOneAndUpdate({ _id: id, userId }, updates, { new: true }),

  deleteJob: async (id, userId) => {
    const job = await Job.findOneAndDelete({ _id: id, userId });
    if (job?.audioFilePath) {
      fs.unlink(job.audioFilePath, () => {});
    }
    return job;
  },

  rerunJob: async (id, userId) => {
    const job = await Job.findOne({ _id: id, userId });
    if (!job) return null;
    if (!job.audioFilePath || !fs.existsSync(job.audioFilePath)) return { error: 'file_missing' };
    if (job.status === 'processing') return { error: 'already_processing' };

    const updated = await Job.findByIdAndUpdate(
      id,
      {
        status: 'processing',
        frameAnalysis: undefined,
        audioSeparation: undefined,
        speechAnalysis: undefined,
        characterAnalysis: undefined,
        voiceCloning: undefined,
        errorMessage: undefined,
      },
      { new: true }
    );

    (async () => {
      const updates = { status: 'complete' };

      try {
        updates.frameAnalysis = await mediaAnalysisService.analyzeFrames(updated.audioFilePath, updated.originalFilename);
      } catch (err) {
        console.error(`Frame analysis failed for job ${updated._id}:`, err.message);
        updates.frameAnalysis = { error: err.message };
      }

      try {
        updates.audioSeparation = await mediaAnalysisService.separateAudio(updated.audioFilePath, updated.originalFilename);
      } catch (err) {
        console.error(`Audio separation failed for job ${updated._id}:`, err.message);
        updates.audioSeparation = { error: err.message };
      }

      try {
        if (updates.audioSeparation?.vocals_path) {
          const backendVocalsPath = toBackendPath(updates.audioSeparation.vocals_path);
          updates.speechAnalysis = await mediaAnalysisService.transcribeAndDiarize(
            backendVocalsPath,
            'vocals.wav'
          );
        } else {
          updates.speechAnalysis = { error: 'no_vocals_available' };
        }
      } catch (err) {
        console.error(`Speech analysis failed for job ${updated._id}:`, err.message);
        updates.speechAnalysis = { error: err.message };
      }

      const SUPPORTED_VOICE_LANGUAGES = ['EN', 'ES', 'FR', 'ZH', 'JP', 'KR'];

      try {
        updates.characterAnalysis = await mediaAnalysisService.detectTrackFaces(updated.audioFilePath, updated.originalFilename);
      } catch (err) {
        console.error(`Character detection failed for job ${updated._id}:`, err.message);
        updates.characterAnalysis = { error: err.message };
      }

      try {
        const targetLang = (updated.language || 'en').toUpperCase();
        const hasSpeechSegments = updates.speechAnalysis?.segments?.length > 0;
        const hasVocalsPath = updates.audioSeparation?.vocals_path;

        if (!SUPPORTED_VOICE_LANGUAGES.includes(targetLang)) {
          updates.voiceCloning = {
            skipped: true,
            reason: `voice_clone_unsupported_language:${targetLang}`,
          };
        } else if (!hasSpeechSegments || !hasVocalsPath) {
          updates.voiceCloning = { error: 'missing_transcription_or_reference_audio' };
        } else {
          const backendVocalsPath = toBackendPath(updates.audioSeparation.vocals_path);
          const combinedText = updates.speechAnalysis.segments
            .map((s) => s.text || s.transcript)
            .filter(Boolean)
            .join(' ');

          const outputPath = `${updated.audioFilePath}.cloned.wav`;
          await mediaAnalysisService.cloneVoice(backendVocalsPath, combinedText, targetLang, outputPath);
          updates.voiceCloning = { output_path: outputPath, language: targetLang };
        }
      } catch (err) {
        console.error(`Voice cloning failed for job ${updated._id}:`, err.message);
        updates.voiceCloning = { error: err.message };
      }

      await Job.findByIdAndUpdate(updated._id, updates);
      console.log(`Media analysis re-run complete for job ${updated._id}`);

      try {
        await createNotification(updated.userId, {
          type: 'job',
          title: 'Job re-run complete',
          message: `Your job "${updated.title}" has finished re-processing.`,
          link: `/job/${updated._id}`,
        });
      } catch (notifErr) {
        console.error('Failed to create job notification:', notifErr);
      }
    })();

    return updated;
  },
};
