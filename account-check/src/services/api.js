import axios from 'axios';

/** Account, availability, and session operations use the backend API. */
export const httpClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  timeout: 10000,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

function messageFrom(error, fallback) {
  return error.response?.data?.error?.message || error.response?.data?.message || error.message || fallback;
}

export async function checkUsernameAvailability(username) {
  try {
    const { data } = await httpClient.get('/availability/username', { params: { username } });
    return { success: data.success, ...data.data };
  } catch (error) {
    error.message = messageFrom(error, 'Unable to check username availability.');
    throw error;
  }
}

export async function checkEmailAvailability(email) {
  try {
    const { data } = await httpClient.get('/availability/email', { params: { email } });
    return { success: data.success, ...data.data };
  } catch (error) {
    error.message = messageFrom(error, 'Unable to check email availability.');
    throw error;
  }
}

export async function registerUser(userData) {
  try {
    const { data } = await httpClient.post('/auth/register', userData);
    return { ...data, user: data.data?.user };
  } catch (error) {
    error.message = messageFrom(error, 'Unable to create your account.');
    throw error;
  }
}

export async function loginUser(credentials) {
  try {
    const { data } = await httpClient.post('/auth/login', credentials);
    return data;
  } catch (error) {
    error.message = messageFrom(error, 'Unable to sign in.');
    throw error;
  }
}

export async function logoutUser() {
  try {
    const { data } = await httpClient.post('/auth/logout');
    return data;
  } catch (error) {
    error.message = messageFrom(error, 'Unable to sign out. Please try again.');
    throw error;
  }
}

export async function getCurrentSession() {
  try {
    const { data } = await httpClient.get('/auth/me');
    return data.user;
  } catch (error) {
    if (error.response?.status === 401) return null;
    error.message = messageFrom(error, 'Unable to restore your session.');
    throw error;
  }
}

