import 'dotenv/config';
import mongoose from 'mongoose';
import { Plan } from '../models/Plan.js';
import { Voice } from '../models/Voice.js';
import { Language } from '../models/Language.js';

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/fullstackdb';

const PLANS = [
  {
    key: 'pro', name: 'Pro', priceMonthly: 25, episodesPerMonth: -1,
    showProfilesLimit: -1, priorityProcessing: true, teamSeats: true, apiAccess: true,
    features: ['Unlimited projects', '1080p exports', 'No watermark', 'Priority support', 'API access', 'Team collaboration'],
  },
  {
    key: 'enterprise', name: 'Enterprise', priceMonthly: 45, episodesPerMonth: -1,
    showProfilesLimit: -1, priorityProcessing: true, teamSeats: true, apiAccess: true,
    features: ['Everything in Pro', '4K exports', 'Custom branding', 'Dedicated account manager', 'SLA guarantee', 'Custom integrations'],
  },
  {
    key: 'max', name: 'Max', priceMonthly: 99, episodesPerMonth: -1,
    showProfilesLimit: -1, priorityProcessing: true, teamSeats: true, apiAccess: true,
    features: ['Everything in Enterprise', '8K exports', 'White-label branding', 'Dedicated infrastructure', '24/7 phone support', 'Custom integrations', 'Early access features'],
  },
];

const PRESET_VOICES = [
  { name: 'Marcus — warm, mid-range', meta: 'ElevenLabs · Male', provider: 'elevenlabs', cloned: false },
  { name: 'Elena — smooth, articulate', meta: 'ElevenLabs · Female', provider: 'elevenlabs', cloned: false },
  { name: 'Kai — natural, conversational', meta: 'ElevenLabs · Male', provider: 'elevenlabs', cloned: false },
  { name: 'Aria — expressive, dynamic', meta: 'ElevenLabs · Female', provider: 'elevenlabs', cloned: false },
  { name: 'Ravi — deep, authoritative', meta: 'ElevenLabs · Male', provider: 'elevenlabs', cloned: false },
];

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
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  for (const plan of PLANS) {
    await Plan.findOneAndUpdate({ key: plan.key }, plan, { upsert: true, new: true });
    console.log(`  Plan "${plan.name}" seeded`);
  }

  for (const voice of PRESET_VOICES) {
    await Voice.findOneAndUpdate({ name: voice.name }, voice, { upsert: true, new: true });
  }
  console.log(`  ${PRESET_VOICES.length} preset voices seeded`);

  for (const lang of LANGUAGES) {
    await Language.findOneAndUpdate({ code: lang.code }, { ...lang, active: true }, { upsert: true, new: true });
  }
  console.log(`  ${LANGUAGES.length} languages seeded`);

  console.log('Done. All data seeded.');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
