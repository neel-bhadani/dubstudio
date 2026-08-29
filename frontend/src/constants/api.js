// Baked in at build time by Vite. Left unset (the `npm run dev` case) it falls
// back to the local API, so nothing about the dev flow changes; the container
// build passes VITE_API_BASE so an image can be pointed at a real origin
// instead of shipping localhost.
export const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:5000/api';
export const MOCAPLENS_SERVICE_URL = 'http://localhost:8006';
