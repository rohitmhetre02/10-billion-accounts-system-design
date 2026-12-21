export const APP_CONFIG = {
  name: 'AccountCheck',
  tagline: 'Username and email availability checking.',
  description: 'Check whether a username or email is available before registering.',
  debounceMs: 500,
};

export const USERNAME_EXAMPLES = [
  'rohit_dev',
  'react_master',
];

export const AVAILABILITY_STATUS = {
  IDLE: 'idle',
  INVALID: 'invalid',
  CHECKING: 'checking',
  AVAILABLE: 'available',
  TAKEN: 'taken',
  ERROR: 'error',
};

export const USERNAME_MESSAGES = {
  IDLE: 'Choose a unique username.',
  INVALID:
    'Username must contain 3–30 characters and only letters, numbers or underscores.',
  CHECKING: 'Checking username availability...',
  AVAILABLE: 'Username is available!',
  TAKEN: 'This username is already taken. Try another one.',
  ERROR: 'Unable to check availability. Please try again.',
};

export const EMAIL_MESSAGES = {
  IDLE: 'Enter a valid email.',
  INVALID: 'Please enter a valid email address with a domain (e.g., name@domain.com).',
  CHECKING: 'Checking email availability...',
  AVAILABLE: 'Email is available.',
  TAKEN: 'Email is already registered.',
  ERROR: 'Unable to check email.',
};

export const ARCHITECTURE_COMPONENTS = [
  {
    id: 'react',
    title: 'React Frontend',
    layer: 'Presentation Layer',
    description:
      'Collects user input, validates format, debounces availability requests, and sends account operations to the Express API. The dashboard shows authenticated account details, not analytics.',
    responsibility:
      'Provides the signup and login interface while treating backend responses as authoritative.',
  },
  {
    id: 'gateway',
    title: 'Express API Controls',
    layer: 'HTTP Service',
    description:
      'The Express application validates requests, applies in-process rate limits, configures Helmet and credentialed CORS, and returns safe error envelopes.',
    responsibility:
      'Provides the current HTTP boundary; a separate gateway and distributed rate limiter are future deployment work.',
  },
  {
    id: 'nodejs',
    title: 'Node.js Backend',
    layer: 'Application Service',
    description:
      'Normalizes identifiers, validates requests, hashes registration passwords, verifies login passwords, and coordinates optional Redis with indexed database queries.',
    responsibility:
      'Implements the account API while CockroachDB enforces identifier uniqueness.',
  },
  {
    id: 'redis',
    title: 'Redis Cache',
    layer: 'Optional Availability Cache',
    description:
      'The implemented optional cache stores short-lived availability booleans for normalized usernames and emails. A miss or error falls back to CockroachDB.',
    responsibility:
      'May avoid repeated indexed reads when configured; real Redis performance has not been measured for this project.',
  },
  {
    id: 'cockroachdb',
    title: 'CockroachDB',
    layer: 'Source of Truth',
    description:
      'Distributed SQL database storing user records with strict UNIQUE constraints on normalized username and email columns.',
    responsibility:
      'Guarantees zero duplicate registrations even under concurrent signup race conditions.',
  },
  {
    id: 'replication',
    title: 'Distributed Database Replication',
    layer: 'Future Deployment Design',
    description:
      'CockroachDB supports distributed ranges and replication, but this project does not define or test a production multi-region cluster topology.',
    responsibility:
      'Would need workload-specific placement, capacity, recovery, and multi-region validation before scale claims.',
  },
];
