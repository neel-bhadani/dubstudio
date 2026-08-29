import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../components/shared/ThemeContext';
import { AppShell } from '../components/layout/AppShell';
import { billingService } from '../services/billingService';
import { useToast } from '../components/shared/Toast';
import { useIsMobile } from '../hooks/useMediaQuery';
import { generateInvoicePdf } from '../utils/generateInvoicePdf';

const formatDate = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
};

const formatCurrency = (amount, currency = 'usd') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 0 }).format(amount / 100);

function detectCardBrand(num) {
  const n = num.replace(/\s/g, '');
  if (/^4/.test(n)) return 'visa';
  if (/^5[1-5]/.test(n) || /^2[2-7]/.test(n)) return 'mastercard';
  if (/^3[47]/.test(n)) return 'amex';
  return 'unknown';
}

function luhnCheck(num) {
  const digits = num.replace(/\s/g, '');
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = parseInt(digits[i], 10);
    if (alternate) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

function formatCardNumber(val) {
  const raw = val.replace(/\D/g, '');
  const brand = detectCardBrand(raw);
  const maxLen = brand === 'amex' ? 15 : 16;
  const trimmed = raw.slice(0, maxLen);
  if (brand === 'amex') {
    const parts = [trimmed.slice(0, 4), trimmed.slice(4, 10), trimmed.slice(10, 15)];
    return parts.filter(Boolean).join(' ');
  }
  const parts = [];
  for (let i = 0; i < trimmed.length; i += 4) parts.push(trimmed.slice(i, i + 4));
  return parts.join(' ');
}

function formatExpiry(val) {
  const raw = val.replace(/\D/g, '');
  if (raw.length >= 2) return raw.slice(0, 2) + '/' + raw.slice(2, 4);
  return raw;
}

function CardBrandIcon({ brand, size = 32 }) {
  if (brand === 'visa') {
    return (
      <svg width={size} height={size * 0.65} viewBox="0 0 48 31" fill="none">
        <rect width="48" height="31" rx="4" fill="#1A1F71" />
        <text x="24" y="20" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="700" fontFamily="'Space Grotesk', sans-serif">VISA</text>
      </svg>
    );
  }
  if (brand === 'mastercard') {
    return (
      <svg width={size} height={size * 0.65} viewBox="0 0 48 31" fill="none">
        <rect width="48" height="31" rx="4" fill="#2D2D2D" />
        <circle cx="19" cy="15.5" r="9" fill="#EB001B" opacity="0.9" />
        <circle cx="29" cy="15.5" r="9" fill="#F79E1B" opacity="0.9" />
      </svg>
    );
  }
  if (brand === 'amex') {
    return (
      <svg width={size} height={size * 0.65} viewBox="0 0 48 31" fill="none">
        <rect width="48" height="31" rx="4" fill="#006FCF" />
        <text x="24" y="19" textAnchor="middle" fill="#fff" fontSize="9" fontWeight="700" fontFamily="'Space Grotesk', sans-serif">AMEX</text>
      </svg>
    );
  }
  return (
    <svg width={size} height={size * 0.65} viewBox="0 0 48 31" fill="none">
      <rect width="48" height="31" rx="4" fill="rgba(255,255,255,0.08)" />
      <text x="24" y="19" textAnchor="middle" fill="rgba(255,255,255,0.4)" fontSize="9" fontWeight="600" fontFamily="'Space Grotesk', sans-serif">CARD</text>
    </svg>
  );
}

const Input = ({ label, value, onChange, type = 'text', placeholder, style, maxLength }) => {
  const { colors } = useTheme();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, ...style }}>
      {label && <span style={{ fontSize: '0.8125rem', color: colors.textDim, fontWeight: 500 }}>{label}</span>}
      <input
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        maxLength={maxLength}
        style={{
          background: 'rgba(255,255,255,0.04)', border: `1px solid ${colors.glassBorder}`,
          borderRadius: 10, padding: '10px 14px', color: colors.text,
          fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.875rem',
          outline: 'none', transition: 'border-color 0.2s',
        }}
        onFocus={(e) => e.currentTarget.style.borderColor = colors.accent}
        onBlur={(e) => e.currentTarget.style.borderColor = colors.glassBorder}
      />
    </div>
  );
};

const Button = ({ children, onClick, variant = 'primary', loading, style, disabled }) => {
  const { colors } = useTheme();
  const isPrimary = variant === 'primary';
  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      style={{
        padding: '10px 20px', borderRadius: 10,
        fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.8125rem', fontWeight: 600,
        cursor: disabled || loading ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        background: isPrimary ? colors.accentGrad : 'transparent',
        color: isPrimary ? '#fff' : colors.text,
        border: isPrimary ? 'none' : `1px solid ${colors.glassBorder}`,
        transition: 'all 0.2s', ...style,
      }}
      onMouseEnter={(e) => { if (!disabled && !loading) e.currentTarget.style.opacity = '0.9'; }}
      onMouseLeave={(e) => { if (!disabled && !loading) e.currentTarget.style.opacity = '1'; }}
    >
      {loading ? 'Loading...' : children}
    </button>
  );
};

const PlanCard = ({ plan, current, onSelect, loading, onAddPayment, isMobile }) => {
  const { colors } = useTheme();
  const isCurrent = current?.planKey === plan.key;
  return (
    <div style={{
      flex: 1, minWidth: isMobile ? '100%' : 220,
      background: isCurrent ? 'rgba(0,230,195,0.06)' : 'rgba(255,255,255,0.02)',
      border: `1px solid ${isCurrent ? colors.accent : colors.glassBorder}`,
      borderRadius: 16, padding: isMobile ? 16 : 24,
      display: 'flex', flexDirection: 'column', gap: isMobile ? 12 : 16,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: isMobile ? '0.875rem' : '1rem', fontWeight: 600, color: colors.text }}>{plan.name}</span>
        {isCurrent && (
          <span style={{
            fontSize: '0.6875rem', fontWeight: 600, textTransform: 'uppercase',
            padding: '3px 10px', borderRadius: 20,
            background: 'rgba(0,230,195,0.15)', color: colors.accent,
          }}>Current</span>
        )}
      </div>
      <div style={{ fontSize: isMobile ? '1.25rem' : '1.5rem', fontWeight: 700, color: colors.text }}>
        {plan.price === 0 ? 'Free' : formatCurrency(plan.price, plan.currency)}
        {plan.price > 0 && <span style={{ fontSize: '0.8125rem', fontWeight: 400, color: colors.textDim }}>/mo</span>}
      </div>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {(plan.features || []).map((f, i) => (
          <li key={i} style={{ fontSize: '0.8125rem', color: colors.textDim, display: 'flex', alignItems: 'center', gap: 8 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={colors.accent} strokeWidth="2">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
            {f}
          </li>
        ))}
      </ul>
      {!isCurrent && (
        <Button onClick={() => onSelect(plan.key)} loading={loading} variant="primary" style={{ marginTop: 'auto', textAlign: 'center' }}>
          {plan.price > (current?.amount || 0) ? 'Upgrade' : 'Downgrade'}
        </Button>
      )}
    </div>
  );
};

const DEMO_PLANS = [
  { key: 'pro', name: 'Pro', price: 2500, currency: 'usd', features: ['Unlimited projects', '1080p exports', 'No watermark', 'Priority support', 'API access', 'Team collaboration'] },
  { key: 'enterprise', name: 'Enterprise', price: 4500, currency: 'usd', features: ['Everything in Pro', '4K exports', 'Custom branding', 'Dedicated account manager', 'SLA guarantee', 'Custom integrations'] },
  { key: 'max', name: 'Max', price: 9900, currency: 'usd', features: ['Everything in Enterprise', '8K exports', 'White-label branding', 'Dedicated infrastructure', '24/7 phone support', 'Custom integrations', 'Early access features'] },
];

const DEMO_SUBSCRIPTION = {
  planKey: 'enterprise',
  status: 'active',
  amount: 4500,
  currency: 'usd',
  currentPeriodEnd: new Date(Date.now() + 25 * 86400000).toISOString(),
};

const BillingPage = ({ onLogout, standalone = true }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const isMobile = useIsMobile();
  const navigate = useNavigate();

  const [plans, setPlans] = useState(DEMO_PLANS);
  const [subscription, setSubscription] = useState(DEMO_SUBSCRIPTION);
  const [invoices, setInvoices] = useState([
    { id: 'inv_1', created: new Date(Date.now() - 30 * 86400000).toISOString(), total: 4500, currency: 'usd', status: 'paid' },
    { id: 'inv_2', created: new Date(Date.now() - 60 * 86400000).toISOString(), total: 4500, currency: 'usd', status: 'paid' },
    { id: 'inv_3', created: new Date(Date.now() - 90 * 86400000).toISOString(), total: 4500, currency: 'usd', status: 'paid' },
  ]);
  const [changingPlan, setChangingPlan] = useState(false);
  const [error, setError] = useState('');

  const [paymentMethods, setPaymentMethods] = useState([
    { id: 'pm_1', brand: 'visa', last4: '4242', expMonth: 12, expYear: 28, holderName: 'John Doe', isDefault: true },
  ]);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [newCard, setNewCard] = useState({ holderName: '', number: '', expiry: '', cvc: '' });
  const [cardError, setCardError] = useState('');
  const [pendingPlanKey, setPendingPlanKey] = useState(null);

  const [promoCode, setPromoCode] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [plansData, subData, invoicesData] = await Promise.all([
        billingService.getPlans().catch(() => null),
        billingService.getSubscription().catch(() => null),
        billingService.getInvoices().catch(() => null),
      ]);
      if (plansData) {
        const p = Array.isArray(plansData) ? plansData : plansData?.plans;
        if (p && p.length > 0) setPlans(p);
      }
      if (subData) {
        const s = subData?.subscription || subData;
        if (s && s.planKey) setSubscription(s);
      }
      if (invoicesData) {
        const inv = Array.isArray(invoicesData) ? invoicesData : invoicesData?.invoices;
        if (inv && inv.length > 0) setInvoices(inv);
      }
    } catch {}
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const openPaymentModal = useCallback((planKey = null) => {
    setPendingPlanKey(planKey);
    setCardError('');
    setNewCard({ holderName: '', number: '', expiry: '', cvc: '' });
    setShowPaymentModal(true);
  }, []);

  const closePaymentModal = useCallback(() => {
    setShowPaymentModal(false);
    setPendingPlanKey(null);
    setCardError('');
  }, []);

  const handleSaveCard = useCallback(() => {
    setCardError('');
    const { holderName, number, expiry, cvc } = newCard;

    if (!holderName.trim()) { setCardError('Cardholder name is required'); return; }
    const rawNum = number.replace(/\s/g, '');
    if (rawNum.length < 13) { setCardError('Card number is too short'); return; }
    if (!luhnCheck(rawNum)) { setCardError('Invalid card number'); return; }
    const [mm, yy] = expiry.split('/');
    const month = parseInt(mm, 10);
    const year = parseInt('20' + yy, 10);
    if (!month || month < 1 || month > 12) { setCardError('Invalid expiry date'); return; }
    const now = new Date();
    const expiryDate = new Date(year, month);
    if (expiryDate <= now) { setCardError('Card has expired'); return; }
    const cvcRaw = cvc.replace(/\D/g, '');
    const isAmex = detectCardBrand(rawNum) === 'amex';
    if (cvcRaw.length < (isAmex ? 4 : 3)) { setCardError('Invalid CVC'); return; }

    const brand = detectCardBrand(rawNum);
    const last4 = rawNum.slice(-4);
    const isDefault = paymentMethods.length === 0;
    const card = {
      id: 'pm_' + Date.now(),
      brand,
      last4,
      expMonth: month,
      expYear: year % 100,
      holderName: holderName.trim(),
      isDefault,
    };

    setPaymentMethods((prev) => [...prev, card]);
    setShowPaymentModal(false);
    setCardError('');
    showToast('Payment method added successfully', 'success');

    if (pendingPlanKey) {
      const pk = pendingPlanKey;
      setPendingPlanKey(null);
      handleChangePlan(pk);
    }
  }, [newCard, paymentMethods, pendingPlanKey, showToast]);

  const handleDeleteCard = useCallback((id) => {
    setPaymentMethods((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (next.length > 0 && !next.some((c) => c.isDefault)) next[0].isDefault = true;
      return next;
    });
    showToast('Payment method removed', 'success');
  }, [showToast]);

  const handleSetDefault = useCallback((id) => {
    setPaymentMethods((prev) => prev.map((c) => ({ ...c, isDefault: c.id === id })));
    showToast('Default payment method updated', 'success');
  }, [showToast]);

  const handleChangePlan = async (planKey) => {
    if (paymentMethods.length === 0) {
      openPaymentModal(planKey);
      return;
    }
    setChangingPlan(true);
    setError('');
    const plan = plans.find(p => p.key === planKey);
    if (plan) {
      setSubscription({ ...subscription, planKey: plan.key, amount: plan.price, currency: plan.currency });
    }
    try {
      await billingService.changePlan(planKey);
      showToast('Plan updated successfully', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to update plan', 'error');
    }
    setChangingPlan(false);
  };

  const handleCancelSubscription = () => {
    showToast('Subscription cancelled', 'success');
  };

  const handleApplyPromo = () => {
    if (promoCode.trim()) {
      showToast('Promo code applied', 'success');
      setPromoCode('');
    }
  };

  const currentPlan = plans.find((p) => p.key === subscription?.planKey);

  const cardStyle = {
    background: 'rgba(6,6,8,0.55)',
    backdropFilter: 'blur(16px)',
    borderRadius: 16,
    border: `1px solid ${colors.glassBorder}`,
    padding: isMobile ? '16px' : '24px',
  };

  const billingContent = (
    <>
      <div style={{ maxWidth: 960, margin: '0 auto', fontFamily: "'Space Grotesk', sans-serif" }}>
        <div style={{ display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', justifyContent: 'space-between', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 12 : 0, marginBottom: 24 }}>
          <div>
            <h1 style={{ fontSize: isMobile ? '1.1rem' : '1.25rem', fontWeight: 600, color: colors.text, margin: 0 }}>Billing</h1>
            <p style={{ fontSize: isMobile ? '0.75rem' : '0.8125rem', color: colors.textDim, margin: '4px 0 0 0' }}>
              Manage your subscription and payment methods
            </p>
          </div>
          {subscription?.status && (
            <span style={{
              padding: '4px 14px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 600,
              textTransform: 'capitalize',
              background: subscription.status === 'active' ? 'rgba(52,199,89,0.12)' :
                          subscription.status === 'trialing' ? 'rgba(255,204,0,0.12)' : 'rgba(255,59,48,0.12)',
              color: subscription.status === 'active' ? '#34C759' :
                     subscription.status === 'trialing' ? '#FFCC00' : '#FF3B30',
            }}>
              {subscription.status}
            </span>
          )}
        </div>

        {error && (
          <div style={{ ...cardStyle, marginBottom: 16, padding: '12px 16px', background: 'rgba(255,59,48,0.08)', borderColor: 'rgba(255,59,48,0.3)' }}>
            <span style={{ fontSize: '0.8125rem', color: '#FF3B30' }}>{error}</span>
          </div>
        )}

        {subscription && (
          <div style={{ ...cardStyle, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <span style={{ fontSize: isMobile ? '0.8125rem' : '0.9375rem', fontWeight: 600, color: colors.text }}>Current Subscription</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(auto-fit, minmax(160px, 1fr))', gap: isMobile ? 12 : 16 }}>
              <div>
                <span style={{ fontSize: isMobile ? '0.625rem' : '0.6875rem', color: colors.textFaint, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Plan</span>
                <div style={{ fontSize: isMobile ? '0.8125rem' : '0.9375rem', color: colors.text, fontWeight: 500, marginTop: 4 }}>
                  {currentPlan?.name || subscription.planKey}
                </div>
              </div>
              <div>
                <span style={{ fontSize: isMobile ? '0.625rem' : '0.6875rem', color: colors.textFaint, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Amount</span>
                <div style={{ fontSize: isMobile ? '0.8125rem' : '0.9375rem', color: colors.text, fontWeight: 500, marginTop: 4 }}>
                  {formatCurrency(subscription.amount, subscription.currency)}
                </div>
              </div>
              <div>
                <span style={{ fontSize: isMobile ? '0.625rem' : '0.6875rem', color: colors.textFaint, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Status</span>
                <div style={{ fontSize: isMobile ? '0.8125rem' : '0.9375rem', fontWeight: 500, marginTop: 4, textTransform: 'capitalize',
                  color: subscription.status === 'active' ? '#34C759' :
                         subscription.status === 'trialing' ? '#FFCC00' : colors.textDim }}>
                  {subscription.status}
                </div>
              </div>
              <div>
                <span style={{ fontSize: isMobile ? '0.625rem' : '0.6875rem', color: colors.textFaint, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Next billing</span>
                <div style={{ fontSize: isMobile ? '0.8125rem' : '0.9375rem', color: colors.text, fontWeight: 500, marginTop: 4 }}>
                  {formatDate(subscription.currentPeriodEnd)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Payment Methods */}
        <div style={{ ...cardStyle, marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 8 : 0, marginBottom: 16 }}>
            <span style={{ fontSize: isMobile ? '0.8125rem' : '0.9375rem', fontWeight: 600, color: colors.text }}>Payment Methods</span>
            <Button variant="secondary" onClick={() => openPaymentModal()}>
              + Add Payment Method
            </Button>
          </div>
          {paymentMethods.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px 16px' }}>
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke={colors.textFaint} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ margin: '0 auto 12px' }}>
                <rect x="1" y="4" width="22" height="16" rx="2" />
                <line x1="1" y1="10" x2="23" y2="10" />
              </svg>
              <p style={{ fontSize: '0.8125rem', color: colors.textDim, margin: '0 0 16px 0' }}>
                No payment methods on file. Add one to subscribe to a plan.
              </p>
              <Button onClick={() => openPaymentModal()}>Add Payment Method</Button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
              {paymentMethods.map((pm, i) => (
                <div key={pm.id} style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '14px 0',
                  borderBottom: i < paymentMethods.length - 1 ? `1px solid ${colors.divider}` : 'none',
                }}>
                  <CardBrandIcon brand={pm.brand} />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: '0.875rem', color: colors.text, fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
                        &bull;&bull;&bull;&bull; &bull;&bull;&bull;&bull; &bull;&bull;&bull;&bull; {pm.last4}
                      </span>
                      {pm.isDefault && (
                        <span style={{
                          fontSize: '0.625rem', fontWeight: 600, textTransform: 'uppercase',
                          padding: '2px 8px', borderRadius: 10,
                          background: 'rgba(0,230,195,0.12)', color: colors.accent,
                        }}>Default</span>
                      )}
                    </div>
                    <span style={{ fontSize: '0.75rem', color: colors.textDim, marginTop: 2, display: 'block' }}>
                      {pm.holderName} &middot; Expires {String(pm.expMonth).padStart(2, '0')}/{String(pm.expYear).padStart(2, '0')}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {!pm.isDefault && (
                      <button
                        onClick={() => handleSetDefault(pm.id)}
                        style={{
                          background: 'none', border: `1px solid ${colors.glassBorder}`, borderRadius: 8,
                          padding: '5px 10px', fontSize: '0.6875rem', fontWeight: 500,
                          color: colors.textDim, cursor: 'pointer', fontFamily: "'Space Grotesk', sans-serif",
                          transition: 'all 0.15s',
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.borderColor = colors.accent; e.currentTarget.style.color = colors.accent; }}
                        onMouseLeave={(e) => { e.currentTarget.style.borderColor = colors.glassBorder; e.currentTarget.style.color = colors.textDim; }}
                      >Set Default</button>
                    )}
                    {paymentMethods.length > 1 && (
                      <button
                        onClick={() => handleDeleteCard(pm.id)}
                        style={{
                          background: 'none', border: '1px solid rgba(255,77,77,0.3)', borderRadius: 8,
                          padding: '5px 10px', fontSize: '0.6875rem', fontWeight: 500,
                          color: '#FF4D4D', cursor: 'pointer', fontFamily: "'Space Grotesk', sans-serif",
                          transition: 'all 0.15s',
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,77,77,0.1)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; }}
                      >Delete</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ ...cardStyle, marginBottom: 16 }}>
          <span style={{ fontSize: isMobile ? '0.8125rem' : '0.9375rem', fontWeight: 600, color: colors.text, marginBottom: 16, display: 'block' }}>
            Available Plans
          </span>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
            {plans.map((plan) => (
              <PlanCard key={plan.key} plan={plan} current={subscription} onSelect={handleChangePlan} loading={changingPlan} isMobile={isMobile} />
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 16, marginBottom: 16, flexWrap: 'wrap', flexDirection: isMobile ? 'column' : 'row' }}>
          <div style={{ ...cardStyle, flex: 1, minWidth: 250 }}>
            <span style={{ fontSize: isMobile ? '0.8125rem' : '0.9375rem', fontWeight: 600, color: colors.text, marginBottom: 12, display: 'block' }}>
              Cancel Subscription
            </span>
            <p style={{ fontSize: isMobile ? '0.75rem' : '0.8125rem', color: colors.textDim, margin: '0 0 12px 0', lineHeight: 1.5 }}>
              Your subscription will remain active until the end of the current billing period.
            </p>
            <Button variant="secondary" onClick={handleCancelSubscription} style={{ color: '#FF3B30', borderColor: 'rgba(255,59,48,0.3)' }}>
              Cancel Subscription
            </Button>
          </div>

          <div style={{ ...cardStyle, flex: 1, minWidth: 250 }}>
            <span style={{ fontSize: isMobile ? '0.8125rem' : '0.9375rem', fontWeight: 600, color: colors.text, marginBottom: 12, display: 'block' }}>
              Promo Code
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <Input placeholder="Enter code" value={promoCode} onChange={(e) => setPromoCode(e.target.value)} style={{ flex: 1 }} />
              <Button onClick={handleApplyPromo} style={{ alignSelf: 'flex-end' }}>Apply</Button>
            </div>
          </div>
        </div>

        <div style={{ ...cardStyle }}>
          <span style={{ fontSize: isMobile ? '0.8125rem' : '0.9375rem', fontWeight: 600, color: colors.text, marginBottom: 16, display: 'block' }}>
            Invoices
          </span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {invoices.map((inv, i) => (
              <div key={inv.id || i} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: isMobile ? '10px 0' : '12px 0',
                borderBottom: i < invoices.length - 1 ? `1px solid ${colors.divider}` : 'none',
                flexDirection: isMobile ? 'column' : 'row',
                gap: isMobile ? 8 : 0,
              }}>
                <div>
                  <div style={{ fontSize: isMobile ? '0.75rem' : '0.8125rem', color: colors.text, fontWeight: 500 }}>
                    {formatDate(inv.created || inv.date)}
                  </div>
                  <div style={{ fontSize: isMobile ? '0.6875rem' : '0.75rem', color: colors.textDim, marginTop: 2 }}>
                    {(inv.status || 'paid').charAt(0).toUpperCase() + (inv.status || 'paid').slice(1)}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, width: isMobile ? '100%' : 'auto', justifyContent: isMobile ? 'space-between' : 'flex-end' }}>
                  <span style={{ fontSize: isMobile ? '0.75rem' : '0.8125rem', color: colors.text, fontWeight: 600 }}>
                    {formatCurrency(inv.total, inv.currency)}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      onClick={() => {
                        sessionStorage.setItem('currentInvoice', JSON.stringify(inv));
                        navigate(`/billing/invoice/${inv.id}`);
                      }}
                      style={{
                        padding: '5px 12px', borderRadius: 8,
                        border: `1px solid ${colors.glassBorder}`, background: 'transparent',
                        color: colors.textDim, fontSize: '0.6875rem', fontWeight: 500,
                        cursor: 'pointer', fontFamily: "'Space Grotesk', sans-serif",
                        transition: 'all 0.15s', whiteSpace: 'nowrap',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.borderColor = colors.accent; e.currentTarget.style.color = colors.accent; }}
                      onMouseLeave={(e) => { e.currentTarget.style.borderColor = colors.glassBorder; e.currentTarget.style.color = colors.textDim; }}
                    >
                      View
                    </button>
                    <button
                      onClick={() => generateInvoicePdf(inv)}
                      style={{
                        padding: '5px 12px', borderRadius: 8,
                        border: 'none', background: 'rgba(0,230,195,0.12)',
                        color: colors.accent, fontSize: '0.6875rem', fontWeight: 500,
                        cursor: 'pointer', fontFamily: "'Space Grotesk', sans-serif",
                        transition: 'all 0.15s', whiteSpace: 'nowrap',
                        display: 'flex', alignItems: 'center', gap: 4,
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(0,230,195,0.2)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(0,230,195,0.12)'; }}
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="7 10 12 15 17 10" />
                        <line x1="12" y1="15" x2="12" y2="3" />
                      </svg>
                      PDF
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Payment Modal */}
      {showPaymentModal && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 100, backdropFilter: 'blur(4px)',
          }}
          onClick={(e) => { if (e.target === e.currentTarget) closePaymentModal(); }}
        >
          <div style={{
            background: colors.elevated, borderRadius: isMobile ? 12 : 16, border: `1px solid ${colors.glassBorder}`,
            padding: 0, width: isMobile ? '95%' : '100%', maxWidth: isMobile ? 'none' : 420, maxHeight: '90vh', overflow: 'auto',
            boxShadow: '0 24px 80px rgba(0,0,0,0.5)',
          }}>
            {/* Header */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: isMobile ? '16px 16px 12px' : '20px 24px 16px', borderBottom: `1px solid ${colors.divider}`,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={colors.accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="1" y="4" width="22" height="16" rx="2" />
                  <line x1="1" y1="10" x2="23" y2="10" />
                </svg>
                <span style={{ fontSize: isMobile ? '0.875rem' : '1rem', fontWeight: 600, color: colors.text }}>Add Payment Method</span>
              </div>
              <button
                onClick={closePaymentModal}
                style={{
                  background: 'none', border: 'none', color: colors.textDim, cursor: 'pointer',
                  padding: 4, borderRadius: 6, display: 'flex', transition: 'color 0.15s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.color = colors.text; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = colors.textDim; }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: isMobile ? '16px' : '20px 24px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              <Input
                label="Cardholder Name"
                value={newCard.holderName}
                onChange={(e) => setNewCard({ ...newCard, holderName: e.target.value })}
                placeholder="John Doe"
              />

              <div style={{ position: 'relative' }}>
                <Input
                  label="Card Number"
                  value={newCard.number}
                  onChange={(e) => setNewCard({ ...newCard, number: formatCardNumber(e.target.value) })}
                  placeholder="4242 4242 4242 4242"
                  maxLength={19}
                />
                <div style={{ position: 'absolute', right: 12, top: 34, pointerEvents: 'none' }}>
                  <CardBrandIcon brand={detectCardBrand(newCard.number)} size={36} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: 12 }}>
                <Input
                  label="Expiry"
                  value={newCard.expiry}
                  onChange={(e) => setNewCard({ ...newCard, expiry: formatExpiry(e.target.value) })}
                  placeholder="MM/YY"
                  maxLength={5}
                  style={{ flex: 1 }}
                />
                <Input
                  label="CVC"
                  value={newCard.cvc}
                  onChange={(e) => setNewCard({ ...newCard, cvc: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                  placeholder={detectCardBrand(newCard.number) === 'amex' ? '1234' : '123'}
                  maxLength={4}
                  style={{ flex: 1 }}
                />
              </div>

              {cardError && (
                <div style={{
                  padding: '10px 14px', borderRadius: 10,
                  background: 'rgba(255,77,77,0.08)', border: '1px solid rgba(255,77,77,0.2)',
                  fontSize: '0.8125rem', color: '#FF4D4D',
                }}>
                  {cardError}
                </div>
              )}

              {pendingPlanKey && (
                <div style={{
                  padding: '10px 14px', borderRadius: 10,
                  background: 'rgba(0,230,195,0.06)', border: `1px solid rgba(0,230,195,0.15)`,
                  fontSize: '0.8125rem', color: colors.textDim, lineHeight: 1.5,
                }}>
                  After saving your card, you'll be switched to the{' '}
                  <strong style={{ color: colors.text }}>{plans.find((p) => p.key === pendingPlanKey)?.name || pendingPlanKey}</strong> plan.
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                <Button variant="secondary" onClick={closePaymentModal} style={{ flex: 1 }}>
                  Cancel
                </Button>
                <Button onClick={handleSaveCard} style={{ flex: 1 }}>
                  Save Card
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );

  return standalone ? <AppShell onLogout={onLogout}>{billingContent}</AppShell> : billingContent;
};

export default BillingPage;
