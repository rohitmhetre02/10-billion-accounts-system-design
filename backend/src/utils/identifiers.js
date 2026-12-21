export function normalizeIdentifier(value) {
  return value.trim().toLowerCase();
}

export function normalizeUsername(username) {
  return normalizeIdentifier(username);
}

export function normalizeEmail(email) {
  return normalizeIdentifier(email);
}
