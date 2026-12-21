import { registerAccount } from '../services/registration.service.js';

export function createRegistrationHandler({ register = registerAccount } = {}) {
  return async function registrationHandler(req, res, next) {
    try {
      const { user } = await register(req.validatedRegistration);
      res.status(201).json({
        success: true,
        message: 'Account registered successfully',
        data: { user },
      });
    } catch (error) {
      next(error);
    }
  };
}

export const registrationHandler = createRegistrationHandler();
