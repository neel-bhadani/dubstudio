import { useState } from 'react';
import { useTheme } from '../shared/ThemeContext';

const fields = [
  { name: 'name', label: 'Name', type: 'text', placeholder: 'Your name...' },
  { name: 'email', label: 'Email', type: 'email', placeholder: 'your@email.com' },
  { name: 'message', label: 'Message', type: 'textarea', placeholder: 'Tell us about your project...' },
];

const ContactPage = () => {
  const { colors } = useTheme();
  const [form, setForm] = useState({ name: '', email: '', message: '' });
  const [sent, setSent] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    setSent(true);
    setTimeout(() => setSent(false), 3000);
  };

  return (
    <div style={{ minHeight: '100vh', padding: '100px 32px 60px' }}>
      <div style={{ maxWidth: '520px', margin: '0 auto' }}>
        <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 300, color: colors.text, margin: '0 0 8px', letterSpacing: '-0.03em', fontSize: 'clamp(1.5rem, 3vw, 2rem)' }}>Contact</h1>
        <p style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.875rem', color: colors.textDim, margin: '0 0 48px', lineHeight: 1.7 }}>Get in touch with us.</p>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {fields.map((field) => (
            <div key={field.name} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '0.6875rem', color: colors.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{field.label}</label>
              {field.type === 'textarea' ? (
                <textarea
                  value={form[field.name]}
                  onChange={(e) => setForm({ ...form, [field.name]: e.target.value })}
                  placeholder={field.placeholder}
                  rows={4}
                  style={{
                    padding: '12px 16px', borderRadius: 8,
                    border: `1px solid ${colors.divider}`,
                    background: 'rgba(14, 14, 18, 0.85)',
                    color: colors.text, resize: 'vertical',
                    fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.8125rem',
                    transition: 'border-color 0.2s',
                  }}
                  onFocus={(e) => { e.currentTarget.style.borderColor = colors.accentDim; }}
                  onBlur={(e) => { e.currentTarget.style.borderColor = colors.divider; }}
                />
              ) : (
                <input
                  value={form[field.name]}
                  onChange={(e) => setForm({ ...form, [field.name]: e.target.value })}
                  type={field.type}
                  placeholder={field.placeholder}
                  style={{
                    padding: '12px 16px', borderRadius: 8,
                    border: `1px solid ${colors.divider}`,
                    background: 'rgba(14, 14, 18, 0.85)',
                    color: colors.text,
                    fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.8125rem',
                    transition: 'border-color 0.2s',
                  }}
                  onFocus={(e) => { e.currentTarget.style.borderColor = colors.accentDim; }}
                  onBlur={(e) => { e.currentTarget.style.borderColor = colors.divider; }}
                />
              )}
            </div>
          ))}
          <button
            type="submit"
            disabled={sent}
            style={{
              padding: '12px 24px', borderRadius: 8,
              background: colors.accentGrad, color: '#fff',
              border: 'none', cursor: sent ? 'default' : 'pointer',
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: '0.8125rem', fontWeight: 500,
              boxShadow: `0 4px 16px ${colors.accentGlow}`,
              opacity: sent ? 0.6 : 1,
              transition: 'opacity 0.2s, transform 0.2s',
            }}
            onMouseEnter={(e) => { if (!sent) e.currentTarget.style.transform = 'scale(1.02)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
          >
            {sent ? 'Message Sent ✓' : 'Send Message'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ContactPage;
