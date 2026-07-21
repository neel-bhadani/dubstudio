import 'dotenv/config';
import mongoose from 'mongoose';
import { Voice } from '../models/Voice.js';

const PRESET_VOICES = [
  { name: 'Marcus — warm, mid-range', meta: 'ElevenLabs · Male', provider: 'elevenlabs', cloned: false },
  { name: 'Elena — smooth, articulate', meta: 'ElevenLabs · Female', provider: 'elevenlabs', cloned: false },
  { name: 'Kai — natural, conversational', meta: 'ElevenLabs · Male', provider: 'elevenlabs', cloned: false },
  { name: 'Aria — expressive, dynamic', meta: 'ElevenLabs · Female', provider: 'elevenlabs', cloned: false },
  { name: 'Ravi — deep, authoritative', meta: 'ElevenLabs · Male', provider: 'elevenlabs', cloned: false },
];

async function seed() {
  const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/fullstackdb';
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  for (const voice of PRESET_VOICES) {
    await Voice.findOneAndUpdate(
      { name: voice.name },
      voice,
      { upsert: true, new: true }
    );
    console.log(`Seeded voice: ${voice.name}`);
  }

  console.log(`Seeded ${PRESET_VOICES.length} preset voices`);
  await mongoose.disconnect();
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
