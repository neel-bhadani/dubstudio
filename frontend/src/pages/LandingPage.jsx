import { useEffect, useState, lazy, Suspense } from 'react';
import { Link, NavLink } from 'react-router-dom';
import Icon from '../components/layout/Icon';
import { MARKETING_NAV } from '../components/layout/nav';
import { Button } from '../components/ui/kit';
import './LandingPage.css';

// three.js is ~600kB. Splitting it out keeps it off the critical path for
// everyone who lands on an app route instead of the marketing page.
const VoiceGlobe = lazy(() => import('../components/three/VoiceGlobe'));

const LANGUAGES = [
  ['Spanish', 'ES'], ['French', 'FR'], ['German', 'DE'], ['Italian', 'IT'],
  ['Portuguese', 'PT'], ['Japanese', 'JA'], ['Korean', 'KO'], ['Mandarin', 'ZH'],
  ['Hindi', 'HI'], ['Arabic', 'AR'], ['Dutch', 'NL'], ['Turkish', 'TR'],
];

const STAGES = [
  {
    n: '01', name: 'Separate', tool: 'Demucs',
    body: 'Vocals lift away from music and effects, so the original mix survives the dub.',
  },
  {
    n: '02', name: 'Transcribe', tool: 'Whisper + pyannote',
    body: 'Word-level timings and speaker turns, which is what makes the dub land in the right place.',
  },
  {
    n: '03', name: 'Translate', tool: 'NLLB-200',
    body: 'Each line is translated with the time it has to fit, not just the words it contains.',
  },
  {
    n: '04', name: 'Synthesize', tool: 'Piper',
    body: 'Speech is generated per segment and fitted to its slot on the timeline.',
  },
  {
    n: '05', name: 'Composite', tool: 'FFmpeg',
    body: 'The new vocal is mixed back under the original bed and muxed to video.',
  },
];

function SiteNav() {
  const [open, setOpen] = useState(false);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const onScroll = () => setStuck(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <header className="sitenav" data-stuck={stuck}>
        <nav className="wrap sitenav__inner" aria-label="Site">
          <Link to="/" className="sitenav__brand">
            <span className="rail__mark">D</span>
            <span className="rail__wordmark">DubStudio</span>
          </Link>

          <div className="sitenav__links">
            {MARKETING_NAV.map((item) => (
              <NavLink key={item.to} to={item.to} className="sitenav__link">
                {item.label}
              </NavLink>
            ))}
          </div>

          <div className="sitenav__cta">
            <Button as={Link} to="/login" variant="ghost">Sign in</Button>
            <Button as={Link} to="/signup" variant="primary">Start dubbing</Button>
            <button
              type="button"
              className="iconbtn sitenav__burger"
              onClick={() => setOpen((v) => !v)}
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
            >
              <Icon name={open ? 'close' : 'menu'} size={20} />
            </button>
          </div>
        </nav>
      </header>

      {open && (
        <div className="sitesheet">
          {MARKETING_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className="sitenav__link"
              onClick={() => setOpen(false)}
            >
              {item.label}
            </NavLink>
          ))}
        </div>
      )}
    </>
  );
}

export default function LandingPage() {
  return (
    <div className="site">
      <SiteNav />

      <section className="hero">
        <div className="hero__canvas">
          <Suspense fallback={null}>
            <VoiceGlobe interactive={false} />
          </Suspense>
        </div>

        <div className="wrap hero__inner">
          <div className="hero__copy">
            <span className="hero__eyebrow"><b>12</b> languages, one pipeline</span>
            <h1>Your video, speaking <em>everyone&rsquo;s</em> language.</h1>
            <p className="hero__lede">
              Upload once. DubStudio separates the vocal, transcribes it, translates
              each line to fit the time it has, and rebuilds the mix — music and
              effects intact.
            </p>
            <div className="hero__actions">
              <Button as={Link} to="/signup" variant="primary" size="lg">
                Start dubbing
              </Button>
              <Button as={Link} to="/product" variant="secondary" size="lg">
                See how it works
              </Button>
            </div>
          </div>

          <div className="hero__stage" aria-hidden="true" />
        </div>
      </section>

      <div className="langs">
        <div className="langs__row">
          {[...LANGUAGES, ...LANGUAGES].map(([name, code], i) => (
            <span key={`${code}-${i}`}><b>{code}</b> {name}</span>
          ))}
        </div>
      </div>

      <section className="section wrap">
        <div className="section__head">
          <span className="label">The pipeline</span>
          <h2>Five stages, and you can watch every one.</h2>
          <p className="page-head__sub">
            Each stage checkpoints its work. If something fails, it resumes from
            the last good step instead of starting over.
          </p>
        </div>

        <div className="pipeline">
          {STAGES.map((s) => (
            <article className="stage" key={s.n}>
              <span className="stage__n">{s.n}</span>
              <h3 className="stage__name">{s.name}</h3>
              <p className="stage__tool">{s.tool}</p>
              <p className="stage__body">{s.body}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="footer">
        <div className="wrap footer__inner">
          <span>DubStudio</span>
          <span className="mono">Twelve languages · CPU pipeline · Self-hosted</span>
        </div>
      </footer>
    </div>
  );
}
