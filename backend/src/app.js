import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { healthHandler } from './controllers/health.controller.js';
import authRouter from './routes/auth.routes.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import { validateRequestOrigin } from './middleware/validateRequestOrigin.js';
import availabilityRouter from './routes/availability.routes.js';

export const app = express();

// Trust only the explicitly configured number of proxies. Keep this at 0 until
// the deployed Render/Netlify forwarding chain has been verified.
app.set('trust proxy', env.TRUST_PROXY_HOPS);
app.disable('x-powered-by');
app.use((req, res, next) => {
  req.requestId = randomUUID();
  res.setHeader('X-Request-Id', req.requestId);
  next();
});
app.use(helmet());
app.use(cors({
  origin: env.FRONTEND_URL,
  credentials: true,
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type'],
}));
app.use(validateRequestOrigin);
app.use(express.json({ limit: '32kb', strict: true }));
app.use('/api/v1', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      error: { code: 'RATE_LIMITED', message: 'Too many requests. Try again later.' },
      requestId: req.requestId,
    });
  },
}));

app.get('/api/v1/health', healthHandler);

app.use('/api/v1/availability', availabilityRouter);
app.use('/api/v1/auth', authRouter);
app.use(notFound);
app.use(errorHandler);
