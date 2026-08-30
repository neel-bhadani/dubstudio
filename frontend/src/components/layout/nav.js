/* Navigation model.
 *
 * One source of truth for both the desktop rail and the mobile drawer, so the
 * two can't drift apart — which is how the old UI ended up with two separate
 * navigation systems showing different things.
 */

export const APP_NAV = [
  {
    section: 'Work',
    items: [
      { to: '/dashboard', label: 'Overview', icon: 'grid' },
      { to: '/upload', label: 'New dub', icon: 'plus', emphasis: true },
      { to: '/jobs', label: 'Jobs', icon: 'stack' },
    ],
  },
  {
    section: 'Library',
    items: [
      { to: '/voices', label: 'Voices', icon: 'wave' },
      { to: '/languages', label: 'Languages', icon: 'globe' },
    ],
  },
  {
    section: 'Account',
    items: [
      { to: '/billing', label: 'Billing', icon: 'card' },
      { to: '/chat', label: 'Support', icon: 'chat' },
      { to: '/settings', label: 'Settings', icon: 'gear' },
    ],
  },
];

export const ADMIN_NAV = [
  {
    section: 'Operations',
    items: [
      { to: '/admin', label: 'Overview', icon: 'grid', end: true },
      { to: '/admin/jobs', label: 'Jobs', icon: 'stack' },
      { to: '/admin/users', label: 'Users', icon: 'users' },
      { to: '/admin/chats', label: 'Conversations', icon: 'chat' },
    ],
  },
  {
    section: 'Catalogue',
    items: [
      { to: '/admin/voices', label: 'Voices', icon: 'wave' },
      { to: '/admin/languages', label: 'Languages', icon: 'globe' },
    ],
  },
  {
    section: 'Revenue',
    items: [
      { to: '/admin/plans', label: 'Plans', icon: 'card' },
      { to: '/admin/subscriptions', label: 'Subscriptions', icon: 'repeat' },
      { to: '/admin/invoices', label: 'Invoices', icon: 'receipt' },
    ],
  },
];

export const MARKETING_NAV = [
  { to: '/product', label: 'Product' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];
