import 'dotenv/config';
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import mongoose from 'mongoose';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import { env } from './config/env.js';
import authRoutes from './routes/auth.route.js';
import jobRoutes from './routes/job.route.js';
import billingRoutes from './routes/billing.route.js';
import voiceRoutes from './routes/voice.route.js';
import languageRoutes from './routes/language.route.js';
import adminRoutes from './routes/admin.route.js';
import chatRoutes from './routes/chat.route.js';
import musicGenerationRoutes from './routes/musicGeneration.route.js';
import notificationRoutes from './routes/notification.route.js';
import { billingService } from './services/billing.service.js';

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: env.clientUrl,
    methods: ['GET', 'POST'],
  },
});

const JWT_SECRET = env.jwtSecret;

// Socket.io auth middleware
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('Authentication required'));
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    socket.userId = decoded.sub;
    next();
  } catch {
    next(new Error('Invalid token'));
  }
});

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.userId}`);

  socket.on('join-chat', (chatId) => {
    socket.join(`chat:${chatId}`);
  });

  socket.on('leave-chat', (chatId) => {
    socket.leave(`chat:${chatId}`);
  });

  socket.on('join-notifications', () => {
    socket.join('notifications');
  });

  socket.on('typing', ({ chatId }) => {
    socket.to(`chat:${chatId}`).emit('user-typing', {
      userId: socket.userId,
      chatId,
    });
  });

  socket.on('stop-typing', ({ chatId }) => {
    socket.to(`chat:${chatId}`).emit('user-stop-typing', {
      userId: socket.userId,
      chatId,
    });
  });

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.userId}`);
  });
});

app.use((req, res, next) => {
  req.io = io;
  next();
});

app.use(cors({ origin: env.clientUrl }));

// Stripe webhook needs raw body — must come before express.json()
app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    const sig = req.headers['stripe-signature'];
    const result = await billingService.handleWebhook(req.body, sig);
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 400).json({ message: err.message || 'Webhook error.' });
  }
});

app.use(express.json({ limit: '50mb' }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/episodes', jobRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/voices', voiceRoutes);
app.use('/api/languages', languageRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/music-generations', musicGenerationRoutes);
app.use('/api/notifications', notificationRoutes);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'DubStudio backend is connected and running!',
  });
});

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(err.statusCode || 500).json({ message: err.message || 'Internal server error.' });
});

mongoose.connect(env.mongoUri)
  .then(() => {
    console.log('MongoDB connected successfully');
  })
  .catch((err) => console.error('MongoDB connection error:', err));

server.listen(env.port, () => {
  console.log(`DubStudio server running on port ${env.port}`);
});
