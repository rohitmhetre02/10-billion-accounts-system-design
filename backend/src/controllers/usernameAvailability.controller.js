import { checkUsernameAvailability } from '../services/usernameAvailability.service.js';

export function createUsernameAvailabilityHandler({ lookup = checkUsernameAvailability } = {}) {
  return async function usernameAvailabilityHandler(req, res, next) {
    try {
      const available = await lookup(req.validatedUsername);
      res.status(200).json({
        success: true,
        data: {
          username: req.validatedUsername,
          available,
        },
      });
    } catch (error) {
      next(error);
    }
  };
}

export const usernameAvailabilityHandler = createUsernameAvailabilityHandler();
