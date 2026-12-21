import { Router } from 'express';
import { emailAvailabilityHandler } from '../controllers/emailAvailability.controller.js';
import { usernameAvailabilityHandler } from '../controllers/usernameAvailability.controller.js';
import { validateEmailAvailabilityQuery } from '../validators/emailAvailability.validator.js';
import { validateUsernameAvailabilityQuery } from '../validators/usernameAvailability.validator.js';

const availabilityRouter = Router();

availabilityRouter.get(
  '/email',
  validateEmailAvailabilityQuery,
  emailAvailabilityHandler,
);

availabilityRouter.get(
  '/username',
  validateUsernameAvailabilityQuery,
  usernameAvailabilityHandler,
);

export default availabilityRouter;
