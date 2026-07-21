import mongoose from 'mongoose';

const planSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true }, // 'starter' | 'pro' | 'studio'
    name: { type: String, required: true },
    priceMonthly: { type: Number, required: true }, // in whole dollars, matches BillingScreen display
    episodesPerMonth: { type: Number, required: true }, // -1 means unlimited
    showProfilesLimit: { type: Number, required: true }, // -1 means unlimited
    priorityProcessing: { type: Boolean, default: false },
    teamSeats: { type: Boolean, default: false },
    apiAccess: { type: Boolean, default: false },
    features: [String], // raw bullet list, rendered verbatim in BillingScreen's planFeatures
    stripePriceId: { type: String, default: null }, // set once Stripe is wired up
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Plan = mongoose.model('Plan', planSchema);
