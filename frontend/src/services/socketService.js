import { API_BASE } from '../constants/api';

/**
 * Real-time client, backed by a plain WebSocket.
 *
 * This replaced socket.io. The wire protocol is a JSON envelope —
 * {event, data} — but the object returned here keeps socket.io's
 * .on/.off/.emit surface, so ChatPage, AdminChatPage and
 * NotificationContext did not need to change.
 *
 * Two behaviours callers depend on and that a bare WebSocket lacks:
 *   - 'connect' fires on every (re)connection, so rooms can be rejoined.
 *   - emit() before the socket is open is queued, not dropped. ChatPage
 *     calls joinRoom() immediately after getSocket(), which is almost
 *     always before the handshake completes.
 */

const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 30000;
const MAX_ATTEMPTS = 10;

let instance = null;

function wsUrl(token) {
  const httpBase = API_BASE.replace(/\/api\/?$/, '');
  const wsBase = httpBase.replace(/^http/, 'ws');
  return `${wsBase}/ws?token=${encodeURIComponent(token)}`;
}

function createClient(token) {
  const handlers = new Map(); // event -> Set<fn>
  let socket = null;
  let attempts = 0;
  let closedByUs = false;
  let reconnectTimer = null;
  let pending = []; // emits issued before the socket opened

  const listeners = (event) => {
    if (!handlers.has(event)) handlers.set(event, new Set());
    return handlers.get(event);
  };

  const dispatch = (event, data) => {
    for (const fn of listeners(event)) {
      try {
        fn(data);
      } catch (err) {
        // One bad handler must not stop the others from running.
        console.error(`socket handler for "${event}" threw:`, err);
      }
    }
  };

  const send = (event, data) => {
    const frame = JSON.stringify({ event, data });
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(frame);
      return true;
    }
    return false;
  };

  const flush = () => {
    const queued = pending;
    pending = [];
    for (const { event, data } of queued) send(event, data);
  };

  const scheduleReconnect = () => {
    if (closedByUs || attempts >= MAX_ATTEMPTS) return;
    // Exponential backoff with jitter, so a server restart doesn't bring
    // every open tab back in the same instant.
    const delay = Math.min(RECONNECT_BASE_MS * 2 ** attempts, RECONNECT_MAX_MS);
    const jittered = delay * (0.75 + Math.random() * 0.5);
    attempts += 1;
    reconnectTimer = setTimeout(connect, jittered);
  };

  function connect() {
    if (closedByUs) return;

    socket = new WebSocket(wsUrl(token));

    socket.onopen = () => {
      attempts = 0;
      flush();
      // Synthetic, to match socket.io. Callers use it to rejoin rooms.
      dispatch('connect');
    };

    socket.onmessage = (raw) => {
      let envelope;
      try {
        envelope = JSON.parse(raw.data);
      } catch {
        return;
      }
      if (envelope && envelope.event) dispatch(envelope.event, envelope.data);
    };

    socket.onclose = (ev) => {
      dispatch('disconnect', ev.reason || 'connection closed');
      // 1008 is the server rejecting our token; retrying cannot fix that.
      if (ev.code === 1008) {
        closedByUs = true;
        dispatch('connect_error', 'authentication failed');
        return;
      }
      scheduleReconnect();
    };

    socket.onerror = () => {
      // Browsers deliberately give no detail here; onclose follows and
      // carries the actionable information.
      dispatch('connect_error', 'connection error');
    };
  }

  connect();

  return {
    on(event, fn) {
      listeners(event).add(fn);
      return this;
    },
    off(event, fn) {
      if (fn) listeners(event).delete(fn);
      else handlers.delete(event);
      return this;
    },
    emit(event, data) {
      if (!send(event, data)) pending.push({ event, data });
      return this;
    },
    get connected() {
      return !!socket && socket.readyState === WebSocket.OPEN;
    },
    disconnect() {
      closedByUs = true;
      clearTimeout(reconnectTimer);
      pending = [];
      handlers.clear();
      if (socket) socket.close(1000, 'client disconnect');
      socket = null;
    },
  };
}

export function getSocket() {
  if (instance) return instance;

  const token = localStorage.getItem('token');
  if (!token) return null;

  instance = createClient(token);
  return instance;
}

export function disconnectSocket() {
  if (instance) {
    instance.disconnect();
    instance = null;
  }
}
