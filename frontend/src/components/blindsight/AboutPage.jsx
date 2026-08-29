import { useTheme } from '../shared/ThemeContext';
import { GlassCard } from '../ui/GlassCard';

const AboutPage = () => {
  const { colors } = useTheme();
  return (
    <div style={{
      minHeight: '100vh',
      padding: '100px 32px 60px',
    }}>
      <div style={{ maxWidth: '760px', margin: '0 auto' }}>
        <p style={{
          fontFamily: "'Space Grotesk', sans-serif",
          fontSize: '0.9375rem', color: colors.textDim,
          lineHeight: 1.7, fontWeight: 300,
          marginBottom: '40px',
        }}>
          DubStudio is an AI-powered dubbing platform built by a collaborative team of engineers,
          linguists, and creative technologists. Our mission is to break language barriers in video content
          through state-of-the-art voice synthesis and translation technology.
        </p>

        <div style={{
          padding: '16px 20px',
          background: 'rgba(14, 14, 18, 0.85)',
          borderRadius: '8px',
          border: `1px solid ${colors.divider}`,
          marginBottom: '48px',
        }}>
          <p style={{
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: '0.8125rem', color: colors.textFaint,
            lineHeight: 1.7, fontWeight: 300, margin: 0,
          }}>
            We leverage advanced speech recognition, neural machine translation, and
            voice cloning to deliver natural-sounding dubs in 40+ languages — preserving
            tone, emotion, and lip-sync accuracy.
          </p>
        </div>

        <Section title="Technology">
          <FeatureRow label="Speech Recognition" desc="Industry-leading ASR with speaker diarization and punctuation restoration." />
          <FeatureRow label="Neural Translation" desc="Context-aware MT engines trained on millions of hours of multilingual content." />
          <FeatureRow label="Voice Synthesis" desc="Expressive TTS with emotion transfer, pitch control, and voice cloning." />
          <FeatureRow label="Lip Sync" desc="AI-driven viseme generation for natural on-screen dubbing." />
        </Section>

        <Section title="Team">
          <p style={{
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: '0.875rem', color: colors.textDim,
            lineHeight: 1.7, fontWeight: 300, margin: 0,
          }}>
            Founded in 2024, DubStudio brings together researchers from top universities
            and engineers with experience at leading tech companies. We are fully remote,
            operating across 12 time zones.
          </p>
        </Section>

        <div style={{ textAlign: 'center', marginTop: '60px', color: colors.textFaint, fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.75rem', fontWeight: 300 }}>
          2024 &ndash; Present
        </div>
      </div>
    </div>
  );
};

const Section = ({ title, children }) => {
  const { colors } = useTheme();
  return (
  <div style={{ marginBottom: '48px' }}>
    <h2 style={{
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: '0.6875rem', fontWeight: 400,
      color: colors.textFaint,
      textTransform: 'uppercase', letterSpacing: '0.1em',
      marginBottom: '20px',
    }}>
      {title}
    </h2>
    {children}
  </div>
  );
};

const FeatureRow = ({ label, desc }) => {
  const { colors } = useTheme();
  return (
    <div style={{
      display: 'flex', gap: '12px',
      padding: '12px 0',
      borderBottom: `1px solid ${colors.divider}`,
      flexWrap: 'wrap',
    }}>
      <span style={{
        flex: '0 0 160px',
        fontFamily: "'Space Grotesk', sans-serif",
        fontSize: '0.8125rem', color: colors.text,
        fontWeight: 400,
      }}>
        {label}
      </span>
      <span style={{
        fontFamily: "'Space Grotesk', sans-serif",
        fontSize: '0.8125rem', color: colors.textDim,
        fontWeight: 300, flex: 1,
      }}>
        {desc}
      </span>
    </div>
  );
};

export default AboutPage;
