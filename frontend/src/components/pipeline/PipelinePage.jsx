import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useIsMobile } from '../../hooks/useIsMobile';
import PipelineStage from './PipelineStage';
import DotRail from './DotRail';

const STAGES = [
  {
    n: '01', key: 'separation', accent: 'cyan',
    title: 'Source separation',
    desc: 'Splitting the source mix into isolated voice, score, and effects stems so nothing but the dialogue gets replaced.',
    meta: [['Input', 'Stereo mix'], ['Output', '3 stems']],
    tag: 'stem split',
  },
  {
    n: '02', key: 'transcribe', accent: 'cyan',
    title: 'Transcription & diarization',
    desc: 'Converting the isolated voice stem into timestamped text, with each line attributed to a speaker.',
    meta: [['Engine', 'AssemblyAI'], ['Output', 'Speaker-tagged transcript']],
    tag: 'speech-to-text',
  },
  {
    n: '03', key: 'translate', accent: 'cyan',
    title: 'Translation',
    desc: 'Carrying meaning and timing across languages — not a literal pass, but one that respects line length and pacing.',
    meta: [['Model', 'Claude'], ['Constraint', 'Timing-aware']],
    tag: 'localization',
  },
  {
    n: '04', key: 'voice', accent: 'warm',
    title: 'Voice matching',
    desc: 'Selecting or cloning a synthetic voice that fits the original performance — tone, age, pacing.',
    meta: [['Engine', 'ElevenLabs / XTTS-v2'], ['Output', 'Voice profile']],
    tag: 'voice cloning',
  },
  {
    n: '05', key: 'tts', accent: 'cyan',
    title: 'Text-to-speech synthesis',
    desc: 'Generating the new-language performance from translated text and the matched voice profile.',
    meta: [['Output', 'Dubbed audio stem'], ['Sync target', 'Original timing']],
    tag: 'synthesis',
  },
  {
    n: '06', key: 'lipsync', accent: 'warm',
    title: 'Lip-sync',
    desc: 'Reshaping mouth movement frame-by-frame so it reads as native to the new audio, not overlaid on it.',
    meta: [['Engine', 'Wav2Lip / Synclabs'], ['Output', 'Synced video track']],
    tag: 'viseme mapping',
  },
  {
    n: '07', key: 'mux', accent: 'cyan',
    title: 'Remix & mux',
    desc: 'Recombining the dubbed voice with the original score and effects stems, then muxing to final delivery.',
    meta: [['Output', 'Final MP4'], ['Stage', 'Delivery']],
    tag: 'final render',
  },
];

const PipelinePage = () => {
  const navigate = useNavigate();
  const [activeStage, setActiveStage] = useState(-1);
  const isMobile = useIsMobile(860);

  useEffect(() => {
    const sections = STAGES.map((_, i) => document.getElementById('pipeline-stage-' + i)).filter(Boolean);
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting && e.intersectionRatio > 0.55) {
            const idx = sections.indexOf(e.target);
            if (idx !== -1) setActiveStage(idx);
          }
        });
      },
      { threshold: [0.55] }
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);

  return (
    <div style={{ minHeight: '100vh' }}>
      {/* Topbar */}
      <div style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 50,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: isMobile ? '20px 24px' : '24px 40px',
        fontSize: 12,
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        color: '#6B7280',
        pointerEvents: 'none',
        mixBlendMode: 'difference',
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          color: '#EDEEF0',
          fontFamily: "'Space Grotesk', sans-serif",
          fontWeight: 700,
          fontSize: 14,
          letterSpacing: '0.02em',
        }}>
          <div style={{
            width: 26, height: 26, borderRadius: 5, background: '#00E6C3',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700,
            color: '#06070A', fontSize: 12, flexShrink: 0,
          }}>D</div>
          DUB<span style={{ color: '#00E6C3' }}>//</span>STUDIO
        </div>
        <div style={{
          display: 'flex',
          gap: 32,
          alignItems: 'center',
          pointerEvents: 'auto',
        }}>
          <span onClick={() => navigate('/product')} style={{ cursor: 'pointer', transition: 'color 0.2s' }}
            onMouseEnter={(e) => e.currentTarget.style.color = '#EDEEF0'}
            onMouseLeave={(e) => e.currentTarget.style.color = '#6B7280'}
          >Product</span>
          <span onClick={() => navigate('/about')} style={{ cursor: 'pointer', transition: 'color 0.2s' }}
            onMouseEnter={(e) => e.currentTarget.style.color = '#EDEEF0'}
            onMouseLeave={(e) => e.currentTarget.style.color = '#6B7280'}
          >About</span>
          <span onClick={() => navigate('/pricing')} style={{ cursor: 'pointer', transition: 'color 0.2s' }}
            onMouseEnter={(e) => e.currentTarget.style.color = '#EDEEF0'}
            onMouseLeave={(e) => e.currentTarget.style.color = '#6B7280'}
          >Pricing</span>
          <span onClick={() => navigate('/mocaplens')} style={{ cursor: 'pointer', transition: 'color 0.2s' }}
            onMouseEnter={(e) => e.currentTarget.style.color = '#EDEEF0'}
            onMouseLeave={(e) => e.currentTarget.style.color = '#6B7280'}
          >MoCapLens</span>
          <span onClick={() => navigate('/signup')} style={{
            cursor: 'pointer',
            border: '1px solid rgba(255,255,255,0.15)',
            color: '#EDEEF0',
            padding: '8px 18px',
            borderRadius: 2,
            fontWeight: 500,
            transition: 'opacity 0.2s',
          }}
            onMouseEnter={(e) => e.currentTarget.style.opacity = '0.85'}
            onMouseLeave={(e) => e.currentTarget.style.opacity = '1'}
          >Sign Up</span>
          <span onClick={() => navigate('/login')} style={{
            cursor: 'pointer',
            background: '#00E6C3',
            color: '#06070A',
            padding: '8px 18px',
            borderRadius: 2,
            fontWeight: 500,
            transition: 'opacity 0.2s',
          }}
            onMouseEnter={(e) => e.currentTarget.style.opacity = '0.85'}
            onMouseLeave={(e) => e.currentTarget.style.opacity = '1'}
          >Sign In</span>
        </div>
      </div>

      {/* Dot rail - hidden on mobile */}
      {!isMobile && <DotRail total={STAGES.length} activeIndex={activeStage} />}

      {/* Hero intro */}
      <section style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: isMobile ? '0 24px' : '0 40px',
        position: 'relative',
      }}>
        <div style={{
          fontSize: 12,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          color: '#6B7280',
          marginBottom: 24,
        }}>
          Case study <span style={{ color: '#00E6C3' }}>/</span> 07 stages
        </div>
        <h1 style={{
          fontFamily: "'Space Grotesk', sans-serif",
          fontWeight: 700,
          fontSize: 'clamp(48px, 9vw, 120px)',
          lineHeight: 0.95,
          letterSpacing: '-0.02em',
          maxWidth: '14ch',
          color: '#EDEEF0',
        }}>
          One video in.<br />Every language out.
        </h1>
        <p style={{
          marginTop: 28,
          maxWidth: '46ch',
          color: '#6B7280',
          fontSize: 15,
          lineHeight: 1.7,
        }}>
          A walkthrough of the seven-stage pipeline that turns a single source track into a fully dubbed, lip-synced deliverable — separation through final mux.
        </p>
        <div style={{
          position: 'absolute',
          bottom: 48,
          left: 40,
          fontSize: 11,
          color: '#6B7280',
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}>
          <span style={{
            width: 1,
            height: 32,
            background: 'linear-gradient(to bottom, #6B7280, transparent)',
            display: 'inline-block',
          }} />
          Scroll
        </div>
      </section>

      {/* Pipeline stages */}
      {STAGES.map((stage, i) => (
        <PipelineStage key={stage.key} stage={stage} index={i} total={STAGES.length} />
      ))}

      {/* Outro CTA */}
      <section style={{
        minHeight: '60vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: isMobile ? '80px 24px' : '0 40px',
        borderTop: '1px solid rgba(255,255,255,0.08)',
      }}>
        <h3 style={{
          fontFamily: "'Space Grotesk', sans-serif",
          fontWeight: 500,
          fontSize: 'clamp(24px, 4vw, 38px)',
          marginBottom: 16,
          color: '#EDEEF0',
        }}>
          Same pipeline. Any language.
        </h3>
        <p style={{
          color: '#6B7280',
          maxWidth: '40ch',
          fontSize: 14,
          lineHeight: 1.7,
          marginBottom: 24,
        }}>
          Every stage above runs per language, per delivery — swap the target language and the same seven steps produce a new dub.
        </p>
        <span
          onClick={() => navigate('/login')}
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: '#06070A',
            background: '#00E6C3',
            padding: '14px 26px',
            borderRadius: 2,
            display: 'inline-block',
            cursor: 'pointer',
            transition: 'opacity 0.2s',
          }}
          onMouseEnter={(e) => e.currentTarget.style.opacity = '0.85'}
          onMouseLeave={(e) => e.currentTarget.style.opacity = '1'}
        >
          Start a dub run
        </span>
      </section>
    </div>
  );
};

export default PipelinePage;
