import { useTheme } from '../shared/ThemeContext';

const plans = [
  {
    name: 'Pro',
    price: '$25',
    period: '/mo',
    features: ['Unlimited projects', '1080p exports', 'No watermark', 'Priority support', 'API access', 'Team collaboration'],
  },
  {
    name: 'Enterprise',
    price: '$45',
    period: '/mo',
    features: ['Everything in Pro', '4K exports', 'Custom branding', 'Dedicated account manager', 'SLA guarantee', 'Custom integrations'],
    featured: true,
  },
  {
    name: 'Max',
    price: '$99',
    period: '/mo',
    features: ['Everything in Enterprise', '8K exports', 'White-label branding', 'Dedicated infrastructure', '24/7 phone support', 'Custom integrations', 'Early access features'],
  },
];

const PricingPage = () => {
  const { colors } = useTheme();
  return (
    <div style={{ minHeight: '100vh', padding: '100px 32px 60px' }}>
      <div style={{ maxWidth: '800px', margin: '0 auto' }}>
        <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 300, color: colors.text, margin: '0 0 8px', letterSpacing: '-0.03em', fontSize: 'clamp(1.5rem, 3vw, 2rem)' }}>Pricing</h1>
        <p style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.875rem', color: colors.textDim, margin: '0 0 48px', lineHeight: 1.7 }}>Simple, transparent pricing for teams of all sizes.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '24px' }}>
          {plans.map((plan) => (
            <div key={plan.name} style={{
              padding: '32px 24px', borderRadius: 12,
              border: `1px solid ${plan.featured ? colors.accentDim : colors.divider}`,
              background: plan.featured ? 'rgba(0, 230, 195, 0.04)' : 'rgba(15, 17, 20, 0.85)',
              position: 'relative',
              transition: 'border-color 0.2s, transform 0.2s',
            }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = colors.accent; e.currentTarget.style.transform = 'translateY(-2px)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = plan.featured ? colors.accentDim : colors.divider; e.currentTarget.style.transform = 'none'; }}
            >
              {plan.featured && (
                <span style={{
                  position: 'absolute', top: -10, left: '50%', transform: 'translateX(-50%)',
                  background: colors.accentGrad, color: '#fff',
                  fontFamily: "'JetBrains Mono', monospace", fontSize: '0.625rem',
                  padding: '2px 12px', borderRadius: 9999,
                  letterSpacing: '0.05em', textTransform: 'uppercase',
                }}>
                  Most Popular
                </span>
              )}
              <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 400, color: colors.text, margin: '0 0 4px', fontSize: '1rem' }}>{plan.name}</h3>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: '1.75rem', color: colors.accent, marginBottom: '24px', fontWeight: 300 }}>
                {plan.price}<span style={{ fontSize: '0.875rem', color: colors.textFaint }}>{plan.period || ''}</span>
              </div>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {plan.features.map((f) => (
                  <li key={f} style={{ padding: '7px 0', fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.8125rem', color: colors.textDim, borderBottom: `1px solid ${colors.divider}` }}>{f}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default PricingPage;
