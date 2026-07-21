import mongoose from 'mongoose';

const subscriptionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    planId: { type: mongoose.Schema.Types.ObjectId, ref: 'Plan', required: true },

    status: {
      type: String,
      enum: ['active', 'past_due', 'canceled', 'trialing'],
      default: 'active',
    },

    currentPeriodStart: { type: Date, default: Date.now },
    currentPeriodEnd: { type: Date, required: true },

    // Usage tracking — powers the "Credits used this cycle" bar in BillingScreen.jsx
    creditsUsedThisCycle: { type: Number, default: 0 },
    creditsLimitThisCycle: { type: Number, required: true },

    stripeCustomerId: { type: String, default: null },
    stripeSubscriptionId: { type: String, default: null },

    cancelAtPeriodEnd: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Subscription = mongoose.model('Subscription', subscriptionSchema);
