import { ROUTES } from './routes';

// Navigation config used by the sidebar rail — one source of truth
export const NAV_ITEMS = [
    {
        section: 'Library',
        links: [
            {
                id: 'upload',
                label: 'New dub',
                icon: 'M12 5v14M5 12h14',
                path: ROUTES.UPLOAD,
            },
            {
                id: 'audio-dub',
                label: 'Audio dub',
                icon: 'M9 18V5l12-2v13 M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
                path: ROUTES.AUDIO_DUB,
            },
            {
                id: 'video-dub',
                label: 'Video dub',
                icon: 'M23 7l-7 5 7 5V7z M14 5H3a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z',
                path: ROUTES.VIDEO_DUB,
            },
        ],
    },
    {
        section: 'Outputs',
        links: [
            {
                id: 'dashboard',
                label: 'Dashboard',
                icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
                path: ROUTES.DASHBOARD,
            },
            {
                id: 'jobs',
                label: 'Jobs',
                icon: 'M3 3h18v18H3zM3 9h18M9 21V9',
                path: '/jobs',
            },
            {
                id: 'voices',
                label: 'Voices',
                icon: 'M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z M19 10v2a7 7 0 0 1-14 0v-2 M12 19v4 M8 23h8',
                path: ROUTES.VOICES,
            },
            {
                id: 'languages',
                label: 'Languages',
                icon: 'M12 22s-8-4.5-8-11.8A8 8 0 0 1 12 2a8 8 0 0 1 8 8.2c0 7.3-8 11.8-8 11.8z M12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
                path: ROUTES.LANGUAGES,
            },
        ],
    },
    {
        section: 'Support',
        links: [
            {
                id: 'chat',
                label: 'Chat',
                icon: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
                path: '/chat',
            },
        ],
    },
];

export const ALL_NAV_LINKS = NAV_ITEMS.flatMap((g) => g.links);