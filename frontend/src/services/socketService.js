import { io } from 'socket.io-client';
import { API_BASE } from '../constants/api';

let socket = null;

export function getSocket() {
    if (socket) return socket;

    const token = localStorage.getItem('token');
    if (!token) return null;

    socket = io(API_BASE.replace('/api', ''), {
        auth: { token },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionAttempts: 10,
    });

    socket.on('connect', () => {
        console.log('Socket connected', socket.id);
    });

    socket.on('disconnect', (reason) => {
        console.log('Socket disconnected:', reason);
    });

    socket.on('connect_error', (err) => {
        console.error('Socket error:', err.message);
    });

    return socket;
}

export function disconnectSocket() {
    if (socket) {
        socket.disconnect();
        socket = null;
    }
}
