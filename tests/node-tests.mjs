import { webcrypto } from 'node:crypto';

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

if (typeof globalThis.btoa !== 'function') {
  globalThis.btoa = (value) => Buffer.from(value, 'binary').toString('base64');
}

const tests = [];

function test(name, fn) {
  tests.push({ name, fn });
}

function assert(condition, message = 'Assertion failed') {
  if (!condition) {
    throw new Error(message);
  }
}

function assertEqual(actual, expected, message) {
  assert(
    actual === expected,
    message || `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
  );
}

const {
  escapeHTML,
  sanitizeHTML,
  validateInput,
  rateLimiter,
  isValidAPIKey,
  generateNonce,
} = await import('../js/security.js');

const {
  APP_CONFIG,
  ELECTION_TIMELINE,
  QUIZ_QUESTIONS,
  SIMULATOR_ROLES,
  SIMULATOR_SCENARIOS,
  SECURITY,
} = await import('../js/constants.js');

const { generateGoogleCalendarURL } = await import('../js/google-services.js');
const { hasRequiredFirebaseConfig } = await import('../js/public-config.js');

test('escapeHTML escapes all dangerous characters', () => {
  assertEqual(
    escapeHTML('&<>"\'/`'),
    '&amp;&lt;&gt;&quot;&#39;&#x2F;&#96;'
  );
});

test('sanitizeHTML removes active content and unsafe attributes', () => {
  const result = sanitizeHTML('<strong onclick="alert(1)">ok</strong><script>alert(1)</script>');
  assertEqual(result, '<strong>ok</strong>');
  assert(!result.includes('onclick'), 'Event handler should be removed');
  assert(!result.includes('script'), 'Script content should be removed');
});

test('validateInput rejects invalid values and escapes valid text', () => {
  assert(!validateInput('').isValid, 'Empty input should be invalid');
  assert(!validateInput('x'.repeat(APP_CONFIG.MAX_INPUT_LENGTH + 1)).isValid, 'Long input should be invalid');

  const result = validateInput('<b>Hello</b>');
  assert(result.isValid, 'Input within length should be valid');
  assertEqual(result.sanitized, '&lt;b&gt;Hello&lt;&#x2F;b&gt;');
});

test('rateLimiter enforces request limits per key', () => {
  rateLimiter.reset('node-test');
  for (let index = 0; index < SECURITY.MAX_RATE_LIMIT_REQUESTS; index++) {
    assert(rateLimiter.check('node-test').allowed, 'Request should be allowed before the limit');
  }

  assert(!rateLimiter.check('node-test').allowed, 'Request should be blocked after the limit');
  rateLimiter.reset('node-test');
});

test('API key and nonce helpers validate expected formats', () => {
  assert(isValidAPIKey('AIzaSyB1234567890abcdefg'), 'Expected sample Gemini key to be accepted');
  assert(!isValidAPIKey('short'), 'Expected short key to be rejected');
  assert(generateNonce().length > 10, 'Nonce should have useful entropy');
  assert(generateNonce() !== generateNonce(), 'Nonces should be unique');
});

test('core election content has complete data structures', () => {
  assertEqual(ELECTION_TIMELINE.length, 10);
  assertEqual(QUIZ_QUESTIONS.length, 15);
  assertEqual(Object.keys(SIMULATOR_ROLES).length, 3);

  for (const roleId of Object.keys(SIMULATOR_ROLES)) {
    assert(SIMULATOR_SCENARIOS[roleId]?.length >= 3, `${roleId} should have scenarios`);
  }
});

test('Google Calendar URL generator encodes complete event data', () => {
  const url = generateGoogleCalendarURL({
    title: 'Election Day',
    date: '2026-11-03',
    description: 'Vote at your station',
    location: 'Polling Station',
  });

  assert(url.startsWith('https://calendar.google.com/calendar/render?'), 'Calendar URL should use Google Calendar');
  assert(url.includes('text=Election+Day'), 'Title should be encoded');
  assert(url.includes('dates=20261103%2F20261103'), 'Date range should be encoded');
  assert(url.includes('ElectIQ'), 'Branding should be present in event details');
});

test('Firebase config validator only accepts complete public config', () => {
  assert(!hasRequiredFirebaseConfig({}), 'Empty config should be rejected');
  assert(
    hasRequiredFirebaseConfig({
      apiKey: 'public-key',
      authDomain: 'example.firebaseapp.com',
      projectId: 'example',
      appId: 'app-id',
    }),
    'Required Firebase fields should be accepted'
  );
});

let passed = 0;

for (const { name, fn } of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`not ok - ${name}`);
    console.error(error?.stack || error?.message || error);
    process.exitCode = 1;
  }
}

console.log(`${passed}/${tests.length} tests passed`);
