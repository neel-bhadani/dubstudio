import { useTheme } from '../components/shared/ThemeContext';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/ui/PageHeader';
import { useIsMobile } from '../hooks/useMediaQuery';
import { generateInvoicePdf } from '../utils/generateInvoicePdf';

const formatDate = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
};

const formatCurrency = (amount, currency = 'usd') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 0 }).format(
    typeof amount === 'number' && amount < 10000 ? amount : amount / 100
  );

const statusColors = {
  paid: { bg: 'rgba(52,199,89,0.12)', color: '#34C759' },
  failed: { bg: 'rgba(255,59,48,0.12)', color: '#FF3B30' },
  refunded: { bg: 'rgba(255,204,0,0.12)', color: '#FFCC00' },
  pending: { bg: 'rgba(255,204,0,0.12)', color: '#FFCC00' },
};

const InvoiceDetailPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const isMobile = useIsMobile();

  const urlParams = new URLSearchParams(window.location.search);
  const hash = window.location.hash;
  const pathParts = window.location.pathname.split('/');
  const invoiceIdFromPath = pathParts[pathParts.length - 1];

  const invoiceData = (() => {
    try {
      const raw = sessionStorage.getItem('currentInvoice');
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  })();

  const invoice = invoiceData || {
    id: invoiceIdFromPath,
    created: new Date().toISOString(),
    total: 0,
    currency: 'usd',
    status: 'paid',
    plan: 'Subscription',
  };

  const user = (() => {
    try {
      const raw = localStorage.getItem('user');
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  })();

  const handleDownloadPdf = () => {
    generateInvoicePdf(invoice, user);
  };

  const cardStyle = {
    background: 'rgba(6,6,8,0.55)',
    backdropFilter: 'blur(16px)',
    borderRadius: 16,
    border: `1px solid ${colors.glassBorder}`,
    padding: isMobile ? '16px' : '24px',
  };

  const status = statusColors[invoice.status] || statusColors.paid;

  return (
    <AppShell onLogout={onLogout}>
      <div style={{ maxWidth: 800, margin: '0 auto', fontFamily: "'Space Grotesk', sans-serif" }}>
        <PageHeader
          eyebrow="Billing"
          title="Invoice"
          description={`Invoice ${invoice.invoiceNumber || invoice.id?.slice(-8)?.toUpperCase() || ''}`}
          actions={
            <button
              onClick={handleDownloadPdf}
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '10px 20px', borderRadius: 10,
                fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.8125rem', fontWeight: 600,
                cursor: 'pointer', background: colors.accentGrad,
                color: '#fff', border: 'none', transition: 'opacity 0.2s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.9'; }}
              onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Download PDF
            </button>
          }
        />

        {/* Invoice Header Card */}
        <div style={{ ...cardStyle, marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', justifyContent: 'space-between', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 16 : 0, marginBottom: 24 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: 6, background: colors.accent,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700,
                  color: '#06070A', fontSize: 14, flexShrink: 0,
                }}>D</div>
                <span style={{ fontSize: '1rem', fontWeight: 700, color: colors.text }}>DUB//STUDIO</span>
              </div>
              <p style={{ fontSize: '0.75rem', color: colors.textDim, margin: 0 }}>
                AI-Powered Video Dubbing Platform
              </p>
            </div>
            <div style={{ textAlign: isMobile ? 'left' : 'right' }}>
              <span style={{
                fontSize: '1.25rem', fontWeight: 700, color: colors.accent,
                letterSpacing: '0.05em', textTransform: 'uppercase',
              }}>Invoice</span>
              <div style={{ fontSize: '0.8125rem', color: colors.textDim, marginTop: 4 }}>
                {invoice.invoiceNumber || invoice.id?.slice(-8)?.toUpperCase() || '—'}
              </div>
            </div>
          </div>

          {/* Meta Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(3, 1fr)', gap: 16, padding: '16px 0', borderTop: `1px solid ${colors.divider}`, borderBottom: `1px solid ${colors.divider}` }}>
            <div>
              <span style={{ fontSize: '0.625rem', color: colors.textFaint, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Issue Date</span>
              <div style={{ fontSize: '0.8125rem', color: colors.text, fontWeight: 500, marginTop: 4 }}>
                {formatDate(invoice.issuedAt || invoice.created)}
              </div>
            </div>
            <div>
              <span style={{ fontSize: '0.625rem', color: colors.textFaint, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Payment Method</span>
              <div style={{ fontSize: '0.8125rem', color: colors.text, fontWeight: 500, marginTop: 4 }}>
                {invoice.paymentMethodLabel || 'Card •••• 4242'}
              </div>
            </div>
            <div>
              <span style={{ fontSize: '0.625rem', color: colors.textFaint, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Status</span>
              <div style={{ marginTop: 4 }}>
                <span style={{
                  fontSize: '0.6875rem', fontWeight: 600, textTransform: 'uppercase',
                  padding: '3px 10px', borderRadius: 20,
                  background: status.bg, color: status.color,
                }}>
                  {invoice.status || 'paid'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* From / To Section */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 16 }}>
          <div style={{ ...cardStyle }}>
            <span style={{ fontSize: '0.625rem', color: colors.textFaint, textTransform: 'uppercase', letterSpacing: '0.05em' }}>From</span>
            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: '0.9375rem', color: colors.text, fontWeight: 600 }}>DubStudio Inc.</div>
              <div style={{ fontSize: '0.8125rem', color: colors.textDim, marginTop: 4 }}>AI Dubbing Platform</div>
              <div style={{ fontSize: '0.8125rem', color: colors.textDim, marginTop: 2 }}>support@dubstudio.io</div>
            </div>
          </div>
          <div style={{ ...cardStyle }}>
            <span style={{ fontSize: '0.625rem', color: colors.textFaint, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Bill To</span>
            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: '0.9375rem', color: colors.text, fontWeight: 600 }}>
                {[user.first_name, user.last_name].filter(Boolean).join(' ') || user.username || '—'}
              </div>
              <div style={{ fontSize: '0.8125rem', color: colors.textDim, marginTop: 4 }}>{user.email || '—'}</div>
            </div>
          </div>
        </div>

        {/* Line Items */}
        <div style={{ ...cardStyle, marginBottom: 16 }}>
          <span style={{ fontSize: '0.9375rem', fontWeight: 600, color: colors.text, marginBottom: 16, display: 'block' }}>
            Order Details
          </span>

          {/* Table Header */}
          <div style={{
            display: 'grid', gridTemplateColumns: '1fr 80px 120px',
            padding: '10px 16px', borderRadius: 8,
            background: 'rgba(255,255,255,0.03)', marginBottom: 4,
          }}>
            <span style={{ fontSize: '0.6875rem', color: colors.textFaint, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Description</span>
            <span style={{ fontSize: '0.6875rem', color: colors.textFaint, textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>Qty</span>
            <span style={{ fontSize: '0.6875rem', color: colors.textFaint, textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'right' }}>Amount</span>
          </div>

          {/* Table Row(s) */}
          {(invoice.items || [{ description: `${invoice.plan || invoice.planName || 'Subscription'} Plan — Monthly`, quantity: 1, amount: invoice.total || invoice.amount || 0 }]).map((item, i) => (
            <div key={i} style={{
              display: 'grid', gridTemplateColumns: '1fr 80px 120px',
              padding: '14px 16px', borderBottom: `1px solid ${colors.divider}`,
            }}>
              <span style={{ fontSize: '0.8125rem', color: colors.text, fontWeight: 500 }}>{item.description}</span>
              <span style={{ fontSize: '0.8125rem', color: colors.textDim, textAlign: 'center' }}>{item.quantity || 1}</span>
              <span style={{ fontSize: '0.8125rem', color: colors.text, fontWeight: 600, textAlign: 'right' }}>
                {formatCurrency(item.amount, invoice.currency)}
              </span>
            </div>
          ))}

          {/* Totals */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, marginTop: 16, paddingTop: 16, borderTop: `1px solid ${colors.divider}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', width: 200 }}>
              <span style={{ fontSize: '0.8125rem', color: colors.textDim }}>Subtotal</span>
              <span style={{ fontSize: '0.8125rem', color: colors.text }}>{formatCurrency(invoice.subtotal || invoice.total || invoice.amount || 0, invoice.currency)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', width: 200 }}>
              <span style={{ fontSize: '0.8125rem', color: colors.textDim }}>Tax</span>
              <span style={{ fontSize: '0.8125rem', color: colors.text }}>{formatCurrency(invoice.tax || 0, invoice.currency)}</span>
            </div>
            <div style={{
              display: 'flex', justifyContent: 'space-between', width: 200,
              padding: '10px 16px', borderRadius: 8,
              background: 'rgba(0,230,195,0.08)', marginTop: 4,
            }}>
              <span style={{ fontSize: '0.875rem', color: colors.accent, fontWeight: 700 }}>Total</span>
              <span style={{ fontSize: '0.875rem', color: colors.accent, fontWeight: 700 }}>
                {formatCurrency(invoice.total || invoice.amount || 0, invoice.currency)}
              </span>
            </div>
          </div>
        </div>

        {/* Footer Note */}
        <div style={{ textAlign: 'center', padding: '16px 0' }}>
          <p style={{ fontSize: '0.75rem', color: colors.textFaint, margin: 0 }}>
            Thank you for your business. For questions about this invoice, contact support@dubstudio.io
          </p>
        </div>
      </div>
    </AppShell>
  );
};

export default InvoiceDetailPage;
