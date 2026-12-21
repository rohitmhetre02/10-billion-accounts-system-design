import { AUTH_COOKIE_NAME, authCookieOptions } from '../services/jwt.service.js';

export function createLogoutHandler({ clearCookieOptions = authCookieOptions() } = {}) {
  return function logoutHandler(_req, res) {
    res.clearCookie(AUTH_COOKIE_NAME, clearCookieOptions);
    res.status(200).json({
      success: true,
      message: 'Signed out successfully',
    });
  };
}

export const logoutHandler = createLogoutHandler();
