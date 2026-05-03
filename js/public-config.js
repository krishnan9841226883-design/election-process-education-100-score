/**
 * @fileoverview Runtime public configuration helpers for ElectIQ.
 *
 * Browser API keys used by Google Maps/Firebase are public identifiers, but
 * keeping deployment-specific values out of source control prevents scanners
 * from treating them as leaked credentials. Values can be supplied through
 * window.ELECTIQ_CONFIG or matching meta tags in index.html.
 * @module public-config
 */

const GLOBAL_CONFIG_NAME = 'ELECTIQ_CONFIG';

export const REQUIRED_FIREBASE_KEYS = Object.freeze([
  'apiKey',
  'authDomain',
  'projectId',
  'appId',
]);

const FIREBASE_KEYS = Object.freeze([
  ...REQUIRED_FIREBASE_KEYS,
  'storageBucket',
  'messagingSenderId',
  'measurementId',
]);

/**
 * Reads a string value from the global runtime config object.
 * @param {string} key - Top-level config key.
 * @returns {string} The config value or an empty string.
 */
function getGlobalValue(key) {
  if (typeof window === 'undefined') {
    return '';
  }

  const config = window[GLOBAL_CONFIG_NAME];
  const value = config && typeof config === 'object' ? config[key] : '';
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Reads a Firebase value from the nested global runtime config object.
 * @param {string} key - Firebase config key.
 * @returns {string} The config value or an empty string.
 */
function getGlobalFirebaseValue(key) {
  if (typeof window === 'undefined') {
    return '';
  }

  const config = window[GLOBAL_CONFIG_NAME];
  const firebase = config && typeof config === 'object' ? config.firebase : null;
  const value = firebase && typeof firebase === 'object' ? firebase[key] : '';
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Reads a content value from a meta tag.
 * @param {string} name - Meta tag name.
 * @returns {string} The meta content or an empty string.
 */
function getMetaValue(name) {
  if (typeof document === 'undefined') {
    return '';
  }

  const meta = document.querySelector(`meta[name="${name}"]`);
  const value = meta?.getAttribute('content') || '';
  return value.trim();
}

/**
 * Reads the Google Maps public key from runtime config.
 * @returns {string} The Maps Embed API key, if configured.
 */
function getMapsEmbedApiKey() {
  return getGlobalValue('mapsEmbedApiKey') || getMetaValue('electiq:maps-api-key');
}

/**
 * Reads Firebase public config from runtime config.
 * @returns {Readonly<Object<string, string>>} Firebase config values.
 */
export function getFirebaseConfig() {
  return Object.freeze(
    FIREBASE_KEYS.reduce((config, key) => {
      config[key] = getGlobalFirebaseValue(key) || getMetaValue(`electiq:firebase:${key}`);
      return config;
    }, {})
  );
}

/**
 * Checks whether the minimum Firebase configuration is present.
 * @param {Object<string, string>} config - Firebase config object.
 * @returns {boolean} Whether Firebase can be initialized.
 */
export function hasRequiredFirebaseConfig(config) {
  return REQUIRED_FIREBASE_KEYS.every((key) => Boolean(config?.[key]));
}

export const PUBLIC_CONFIG = Object.freeze({
  mapsEmbedApiKey: getMapsEmbedApiKey(),
  firebase: getFirebaseConfig(),
});
