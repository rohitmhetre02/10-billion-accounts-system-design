import { env } from '../config/env.js';
import { loginAccount } from '../services/authentication.service.js';
import { AUTH_COOKIE_NAME, authCookieOptions, issueAccessToken, jwtCookieMaxAge } from '../services/jwt.service.js';

export function createLoginHandler({ authenticate = loginAccount, tokenIssuer = issueAccessToken } = {}) {
  return async function loginHandler(req, res, next) {
    try {
      const user = await authenticate(req.validatedLogin);
      const token = tokenIssuer(user.id);
      res.cookie(AUTH_COOKIE_NAME, token, {
        ...authCookieOptions(env.NODE_ENV),
        maxAge: jwtCookieMaxAge(),
      });
      res.status(200).json({
        success: true,
        message: 'Signed in successfully',
        user,
      });
    } catch (error) {
      next(error);
    }
  };
}

export const loginHandler = createLoginHandler();
