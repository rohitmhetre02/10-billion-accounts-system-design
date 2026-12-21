import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { loginHandler } from '../controllers/login.controller.js';
import { currentAccountHandler } from '../controllers/currentAccount.controller.js';
import { logoutHandler } from '../controllers/logout.controller.js';
import { registrationHandler } from '../controllers/registration.controller.js';
import { requireAuthentication } from '../middleware/requireAuthentication.js';
import { validateLoginBody } from '../validators/login.validator.js';
import { validateRegistrationBody } from '../validators/registration.validator.js';

const authRouter = Router();
const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      error: { code: 'RATE_LIMITED', message: 'Too many login attempts. Try again later.' },
      requestId: req.requestId,
    });
  },
});

authRouter.post('/register', validateRegistrationBody, registrationHandler);
authRouter.post('/login', loginRateLimiter, validateLoginBody, loginHandler);
authRouter.post('/logout', logoutHandler);
authRouter.get('/me', requireAuthentication, currentAccountHandler);

export default authRouter;
