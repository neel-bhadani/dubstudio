import mongoose from 'mongoose';

const invoiceSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    subscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subscription', required: true },

    planNameAtPurchase: { type: String, required: true }, // snapshot, survives plan renames
    amount: { type: Number, required: true }, // dollars
    currency: { type: String, default: 'usd' },

    status: { type: String, enum: ['paid', 'failed', 'refunded'], default: 'paid' },

    paymentMethodLabel: { type: String, default: null }, // e.g. "Visa •••• 4421"
    stripeInvoiceId: { type: String, default: null },
    pdfUrl: { type: String, default: null }, // for the download button

    issuedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

invoiceSchema.index({ userId: 1, issuedAt: -1 });

export const Invoice = mongoose.model('Invoice', invoiceSchema);
