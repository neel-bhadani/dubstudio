/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],

  // Preflight is off on purpose. Tailwind's base reset rewrites margins,
  // heading sizes and button styling globally, and this app still has ~20
  // pages built on inline styles that assume browser defaults. Turning it on
  // would silently restyle every one of them. The NexonDub shell applies its
  // own scoped baseline instead — see src/design/nexon.css.
  corePlugins: { preflight: false },

  theme: {
    extend: {
      colors: {
        // Deep Obsidian Slate — the ground everything sits on.
        obsidian: '#0B0F17',
        // Translucent glass surface. Used at 60% with a backdrop blur; the
        // solid value is here for the rare case a surface must be opaque.
        glass: '#161F30',
        hairline: '#1E293B',

        brand: {
          violet: '#7C3AED',
          indigo: '#4F46E5',
        },

        state: {
          processing: '#F59E0B',
          success: '#10B981',
          error: '#EF4444',
        },

        ink: {
          DEFAULT: '#FFFFFF',
          muted: '#94A3B8',
        },
      },

      fontFamily: {
        // Plus Jakarta Sans for UI, JetBrains Mono for anything a machine
        // produced: timecodes, job ids, stage names, byte counts.
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },

      backgroundImage: {
        'brand-gradient': 'linear-gradient(135deg, #7C3AED 0%, #4F46E5 100%)',
        'brand-sheen': 'linear-gradient(135deg, rgba(124,58,237,.18), rgba(79,70,229,.06))',
      },

      boxShadow: {
        // The neon lift on hover. Deliberately restrained — a glow that reads
        // as a halo rather than a light source.
        glow: '0 0 0 1px rgba(124,58,237,.35), 0 8px 32px -8px rgba(124,58,237,.45)',
        'glow-soft': '0 0 24px -6px rgba(124,58,237,.35)',
        panel: '0 1px 2px rgba(0,0,0,.5), 0 16px 48px -24px rgba(0,0,0,.7)',
      },

      keyframes: {
        // The AI status dot: a slow breath, not a blink.
        breathe: {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '.45', transform: 'scale(.82)' },
        },
        halo: {
          '0%': { opacity: '.55', transform: 'scale(1)' },
          '70%, 100%': { opacity: '0', transform: 'scale(2.6)' },
        },
        // Waveform bars while a stage is running.
        bar: {
          '0%, 100%': { transform: 'scaleY(.28)' },
          '50%': { transform: 'scaleY(1)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        breathe: 'breathe 2.4s ease-in-out infinite',
        halo: 'halo 2.4s ease-out infinite',
        bar: 'bar 1.1s ease-in-out infinite',
        shimmer: 'shimmer 1.8s infinite',
      },
    },
  },

  plugins: [],
};
