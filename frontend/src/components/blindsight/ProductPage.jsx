import { useTheme } from '../shared/ThemeContext';

const ProductPage = () => {
  const { colors } = useTheme();
  const features = [
    { title: 'AI-Powered Dubbing', desc: 'Upload once, dub into 40+ languages with natural-sounding voices. Preserves tone, emotion, and timing.' },
    { title: 'Real-Time Preview', desc: 'See and hear your dubs instantly. Fine-tune timing, pitch, and emphasis on the fly.' },
    { title: 'Voice Cloning', desc: 'Clone any voice from just 30 seconds of audio. Maintain brand voice consistency across all markets.' },
    { title: 'Lip-Sync Engine', desc: 'AI-viseme generation matches dubbed audio to on-screen mouth movements for a natural viewing experience.' },
    { title: 'Team Collaboration', desc: 'Invite translators, reviewers, and project managers. Track progress with version history.' },
    { title: 'Analytics Dashboard', desc: 'Monitor usage, quality scores, and localization ROI with built-in analytics.' },
  ];

  return (
    <div style={{ minHeight: '100vh', padding: '100px 32px 60px' }}>
      <div style={{ maxWidth: '800px', margin: '0 auto' }}>
        <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 300, color: colors.text, margin: '0 0 8px', letterSpacing: '-0.03em', fontSize: 'clamp(1.5rem, 3vw, 2rem)' }}>Product</h1>
        <p style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.875rem', color: colors.textDim, margin: '0 0 48px', lineHeight: 1.7 }}>A modern AI dubbing platform built for global content creators.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>
          {features.map((f) => (
            <div key={f.title} style={{
              padding: '24px', borderRadius: 12,
              border: `1px solid ${colors.divider}`,
              background: 'rgba(14, 14, 18, 0.85)',
              transition: 'border-color 0.2s, transform 0.2s',
            }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = colors.accentDim; e.currentTarget.style.transform = 'translateY(-1px)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = colors.divider; e.currentTarget.style.transform = 'none'; }}
            >
              <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 400, color: colors.text, margin: '0 0 8px', fontSize: '1rem' }}>{f.title}</h3>
              <p style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.8125rem', color: colors.textDim, margin: 0, lineHeight: 1.6 }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default ProductPage;
