import Stripe from 'stripe';
import { Plan } from '../models/Plan.js';
import { Subscription } from '../models/Subscription.js';
import { Invoice } from '../models/Invoice.js';
import { ApiError } from '../errors/ApiError.js';

const STRIPE_KEY = process.env.STRIPE_SECRET_KEY || null;
const stripe = STRIPE_KEY ? new Stripe(STRIPE_KEY) : null;

export const billingService = {
  async getPlans() {
    const plans = await Plan.find({ isActive: true }).sort({ priceMonthly: 1 }).lean();
    return plans.map((p) => ({
      key: p.key,
      name: p.name,
      price: p.priceMonthly * 100,
      currency: 'usd',
      features: p.features,
    }));
  },

  async getSubscription(userId) {
    const sub = await Subscription.findOne({ userId }).populate('planId').lean();
    if (!sub) {
      const defaultPlan = await Plan.findOne().lean();
      return {
        planKey: defaultPlan?.key || 'pro',
        status: 'active',
        amount: (defaultPlan?.priceMonthly || 25) * 100,
        currency: 'usd',
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
      };
    }
    const plan = sub.planId;
    return {
      planKey: plan?.key || 'pro',
      status: sub.status,
      amount: (plan?.priceMonthly || 25) * 100,
      currency: 'usd',
      currentPeriodEnd: sub.currentPeriodEnd,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    };
  },

  async getInvoices(userId) {
    const invoices = await Invoice.find({ userId }).sort({ issuedAt: -1 }).lean();
    return invoices.map((inv) => ({
      id: inv._id,
      created: inv.issuedAt,
      total: inv.amount * 100,
      currency: 'usd',
      plan: inv.planNameAtPurchase,
      status: inv.status,
      pdfUrl: inv.pdfUrl,
    }));
  },

  async changePlan(userId, planKey) {
    const plan = await Plan.findOne({ key: planKey, isActive: true });
    if (!plan) throw new ApiError('Plan not found.', 404);

    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setMonth(periodEnd.getMonth() + 1);

    const sub = await Subscription.findOneAndUpdate(
      { userId },
      {
        userId,
        planId: plan._id,
        status: 'active',
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        creditsUsedThisCycle: 0,
        creditsLimitThisCycle: plan.episodesPerMonth === -1 ? 999999 : plan.episodesPerMonth,
        cancelAtPeriodEnd: false,
      },
      { upsert: true, new: true }
    );

    await Invoice.create({
      userId,
      subscriptionId: sub._id,
      planNameAtPurchase: plan.name,
      amount: plan.priceMonthly,
      status: 'paid',
      paymentMethodLabel: 'Card •••• 4242',
      issuedAt: now,
    });

    return { message: `Switched to ${plan.name} plan.` };
  },

  async cancelSubscription(userId) {
    const sub = await Subscription.findOne({ userId });
    if (!sub) throw new ApiError('No active subscription.', 404);

    sub.cancelAtPeriodEnd = true;
    await sub.save();

    return { message: 'Subscription will cancel at period end.', currentPeriodEnd: sub.currentPeriodEnd };
  },

  async createCheckoutSession(userId, planKey) {
    const plan = await Plan.findOne({ key: planKey, isActive: true });
    if (!plan) throw new ApiError('Plan not found.', 404);

    if (!stripe) {
      return { url: null, local: true, planKey };
    }

    const sub = await Subscription.findOne({ userId });
    let stripeCustomerId = sub?.stripeCustomerId;

    if (!stripeCustomerId) {
      const { User } = await import('../models/User.js');
      const user = await User.findById(userId);
      if (!user) throw new ApiError('User not found.', 404);
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: { userId: userId.toString() },
      });
      stripeCustomerId = customer.id;
      if (sub) {
        sub.stripeCustomerId = stripeCustomerId;
        await sub.save();
      }
    }

    const session = await stripe.checkout.sessions.create({
      customer: stripeCustomerId,
      mode: 'subscription',
      line_items: [{ price: plan.stripePriceId, quantity: 1 }],
      success_url: `${process.env.CLIENT_URL || 'http://localhost:5173'}/billing?success=true`,
      cancel_url: `${process.env.CLIENT_URL || 'http://localhost:5173'}/billing?canceled=true`,
      metadata: { userId: userId.toString(), planKey },
    });

    return { url: session.url };
  },

  async createPortalSession(userId) {
    if (!stripe) {
      return { url: null, local: true };
    }

    const sub = await Subscription.findOne({ userId });
    if (!sub?.stripeCustomerId) throw new ApiError('No Stripe customer found.', 404);

    const session = await stripe.billingPortal.sessions.create({
      customer: sub.stripeCustomerId,
      return_url: `${process.env.CLIENT_URL || 'http://localhost:5173'}/billing`,
    });

    return { url: session.url };
  },

  async handleWebhook(rawBody, signature) {
    if (!stripe) throw new ApiError('Stripe not configured.', 400);

    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) throw new ApiError('Webhook secret not configured.', 500);

    let event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch {
      throw new ApiError('Webhook signature verification failed.', 400);
    }

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        const userId = session.metadata?.userId;
        const planKey = session.metadata?.planKey;
        if (userId && planKey) {
          await this.changePlan(userId, planKey);
        }
        break;
      }
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const stripeSub = event.data.object;
        const sub = await Subscription.findOne({ stripeCustomerId: stripeSub.customer });
        if (sub) {
          sub.status = stripeSub.status === 'canceled' ? 'canceled' : stripeSub.status === 'past_due' ? 'past_due' : 'active';
          if (stripeSub.status === 'canceled') sub.cancelAtPeriodEnd = false;
          await sub.save();
        }
        break;
      }
      case 'invoice.paid': {
        const invoice = event.data.object;
        const subRecord = await Subscription.findOne({ stripeCustomerId: invoice.customer });
        if (subRecord) {
          await Invoice.create({
            userId: subRecord.userId,
            subscriptionId: subRecord._id,
            planNameAtPurchase: invoice.lines?.data?.[0]?.description || 'Subscription',
            amount: (invoice.amount_paid || 0) / 100,
            status: 'paid',
            stripeInvoiceId: invoice.id,
            pdfUrl: invoice.invoice_pdf || null,
            issuedAt: new Date(invoice.created * 1000),
          });
        }
        break;
      }
    }

    return { received: true };
  },
};
