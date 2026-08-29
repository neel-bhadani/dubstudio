import { useTheme } from '../shared/ThemeContext';

export const PageHeader = ({ eyebrow, title, description, actions }) => {
  const { colors } = useTheme();

  return (
    <header style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      flexWrap: 'wrap',
      gap: '16px',
      marginBottom: '32px',
    }}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <span style={{
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: '0.6875rem',
          letterSpacing: '.08em',
          textTransform: 'uppercase',
          color: colors.accent,
        }}>
          {eyebrow}
        </span>
        <h1 style={{
          fontFamily: "'Space Grotesk', sans-serif",
          fontSize: 'clamp(1.5rem, 4vw, 1.75rem)',
          fontWeight: 600,
          color: colors.text,
          margin: '8px 0 0',
        }}>
          {title}
        </h1>
        {description && (
          <p style={{
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: '0.875rem',
            color: colors.textDim,
            margin: '8px 0 0',
            maxWidth: '480px',
          }}>
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          flexShrink: 0,
          alignSelf: 'flex-start',
        }}>
          {actions}
        </div>
      )}
    </header>
  );
};

export const Eyebrow = ({ children }) => {
  const { colors } = useTheme();
  return (
    <span style={{
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: '0.6875rem',
      letterSpacing: '.08em',
      textTransform: 'uppercase',
      color: colors.accent,
    }}>
      {children}
    </span>
  );
};

export const PageTitle = ({ children, style }) => {
  const { colors } = useTheme();
  return (
    <h1 style={{
      fontFamily: "'Space Grotesk', sans-serif",
      fontSize: 'clamp(1.5rem, 4vw, 1.75rem)',
      fontWeight: 600,
      color: colors.text,
      margin: '8px 0 0',
      ...style,
    }}>
      {children}
    </h1>
  );
};

export const PageSub = ({ children }) => {
  const { colors } = useTheme();
  return (
    <p style={{
      fontFamily: "'Space Grotesk', sans-serif",
      fontSize: '0.875rem',
      color: colors.textDim,
      margin: '8px 0 0',
      maxWidth: '480px',
    }}>
      {children}
    </p>
  );
};
