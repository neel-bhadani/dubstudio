import 'dotenv/config';
import mongoose from 'mongoose';
import { Language } from '../models/Language.js';

const LANGUAGES = [
  { name: 'Spanish', code: 'ES', isDefault: true },
  { name: 'French', code: 'FR' },
  { name: 'German', code: 'DE' },
  { name: 'Italian', code: 'IT' },
  { name: 'Portuguese', code: 'PT' },
  { name: 'Japanese', code: 'JA' },
  { name: 'Korean', code: 'KO' },
  { name: 'Mandarin Chinese', code: 'ZH' },
  { name: 'Hindi', code: 'HI' },
  { name: 'Arabic', code: 'AR' },
  { name: 'Dutch', code: 'NL' },
  { name: 'Turkish', code: 'TR' },
];

async function seed() {
  const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/fullstackdb';
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  for (const lang of LANGUAGES) {
    await Language.findOneAndUpdate(
      { code: lang.code },
      { ...lang, active: true },
      { upsert: true, new: true }
    );
    console.log(`Seeded language: ${lang.name} (${lang.code})`);
  }

  console.log(`Seeded ${LANGUAGES.length} languages`);
  await mongoose.disconnect();
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
