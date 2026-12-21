import { checkEmailAvailability } from '../services/emailAvailability.service.js';

export function createEmailAvailabilityHandler({ lookup = checkEmailAvailability } = {}) {
  return async function emailAvailabilityHandler(req, res, next) {
    try {
      const available = await lookup(req.validatedEmail);
      res.status(200).json({
        success: true,
        data: {
          email: req.validatedEmail,
          available,
        },
      });
    } catch (error) {
      next(error);
    }
  };
}

export const emailAvailabilityHandler = createEmailAvailabilityHandler();
