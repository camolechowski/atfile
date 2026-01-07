// =============================================================================
// Authentication Module - Supports PAT and OAuth flows
// =============================================================================

import type { GitHubUser, TokenValidationResult } from './types';

// Storage keys
export const AUTH_KEYS = {
  // PAT auth
  PAT_TOKEN: 'githubToken',

  // OAuth auth
  OAUTH_TOKEN: 'oauthToken',
  OAUTH_REFRESH_TOKEN: 'oauthRefreshToken',
  OAUTH_EXPIRY: 'oauthTokenExpiry',
  OAUTH_USER: 'oauthUser',

  // Feature flags
  OAUTH_ENABLED: 'oauthEnabled',
} as const;

// Settings keys
export const SETTINGS_KEYS = {
  TRIGGER: 'triggerPattern',
  HIDE_GITHUB_MENTIONS: 'hideGitHubMentions',
} as const;

// Default settings
export const DEFAULT_SETTINGS = {
  trigger: '@/',
  hideGitHubMentions: false,
} as const;

export interface ExtensionSettings {
  trigger: string;
  hideGitHubMentions: boolean;
}

/**
 * Get extension settings.
 */
export async function getSettings(): Promise<ExtensionSettings> {
  const storage = await chrome.storage.local.get([
    SETTINGS_KEYS.TRIGGER,
    SETTINGS_KEYS.HIDE_GITHUB_MENTIONS,
  ]);

  return {
    trigger: storage[SETTINGS_KEYS.TRIGGER] ?? DEFAULT_SETTINGS.trigger,
    hideGitHubMentions: storage[SETTINGS_KEYS.HIDE_GITHUB_MENTIONS] ?? DEFAULT_SETTINGS.hideGitHubMentions,
  };
}

/**
 * Save extension settings.
 */
export async function saveSettings(settings: Partial<ExtensionSettings>): Promise<void> {
  const data: Record<string, unknown> = {};

  if (settings.trigger !== undefined) {
    data[SETTINGS_KEYS.TRIGGER] = settings.trigger;
  }

  if (settings.hideGitHubMentions !== undefined) {
    data[SETTINGS_KEYS.HIDE_GITHUB_MENTIONS] = settings.hideGitHubMentions;
  }

  await chrome.storage.local.set(data);
}

export interface AuthState {
  isAuthenticated: boolean;
  authMethod: 'pat' | 'oauth' | null;
  user: string | null;
  token: string | null;
}

export interface OAuthConfig {
  clientId: string;
  redirectUri: string;
  authorizeUrl: string;
  tokenUrl: string;
  scopes: string[];
}

// =============================================================================
// GitHub Device Flow
// =============================================================================

export interface DeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

export interface DeviceFlowTokenResponse {
  access_token: string;
  token_type: string;
  scope: string;
}

export interface DeviceFlowError {
  error: 'authorization_pending' | 'slow_down' | 'expired_token' | 'access_denied' | string;
  error_description?: string;
}

export type DeviceFlowPollResult =
  | { status: 'pending' }
  | { status: 'success'; token: string }
  | { status: 'error'; error: string };

/**
 * Start the GitHub Device Flow by requesting a device code.
 */
export async function startDeviceFlow(clientId: string): Promise<DeviceCodeResponse> {
  const params = new URLSearchParams({
    client_id: clientId,
    scope: 'repo',
  });

  const response = await fetch('https://github.com/login/device/code', {
    method: 'POST',
    headers: {
      'Accept': 'application/json',
    },
    body: params,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Failed to start device flow: ${response.status} - ${text}`);
  }

  return response.json();
}

/**
 * Poll for the access token during device flow.
 */
export async function pollDeviceFlowToken(
  clientId: string,
  deviceCode: string
): Promise<DeviceFlowPollResult> {
  const params = new URLSearchParams({
    client_id: clientId,
    device_code: deviceCode,
    grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
  });

  const response = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      'Accept': 'application/json',
    },
    body: params,
  });

  if (!response.ok) {
    return { status: 'error', error: `HTTP ${response.status}` };
  }

  const data = await response.json();

  // Check for errors
  if (data.error) {
    if (data.error === 'authorization_pending') {
      return { status: 'pending' };
    }
    if (data.error === 'slow_down') {
      // Need to increase polling interval
      return { status: 'pending' };
    }
    return { status: 'error', error: data.error_description || data.error };
  }

  // Success - we have a token
  if (data.access_token) {
    return { status: 'success', token: data.access_token };
  }

  return { status: 'error', error: 'Unknown response' };
}

/**
 * Get the current authentication state.
 * Checks OAuth first (if enabled), then falls back to PAT.
 */
export async function getAuthState(): Promise<AuthState> {
  const storage = await chrome.storage.local.get([
    AUTH_KEYS.PAT_TOKEN,
    AUTH_KEYS.OAUTH_TOKEN,
    AUTH_KEYS.OAUTH_USER,
    AUTH_KEYS.OAUTH_ENABLED,
  ]);

  // Check OAuth first (if enabled and configured)
  if (storage[AUTH_KEYS.OAUTH_ENABLED] && storage[AUTH_KEYS.OAUTH_TOKEN]) {
    return {
      isAuthenticated: true,
      authMethod: 'oauth',
      user: storage[AUTH_KEYS.OAUTH_USER] || null,
      token: storage[AUTH_KEYS.OAUTH_TOKEN],
    };
  }

  // Fall back to PAT
  if (storage[AUTH_KEYS.PAT_TOKEN]) {
    return {
      isAuthenticated: true,
      authMethod: 'pat',
      user: null, // PAT doesn't store user info by default
      token: storage[AUTH_KEYS.PAT_TOKEN],
    };
  }

  return {
    isAuthenticated: false,
    authMethod: null,
    user: null,
    token: null,
  };
}

/**
 * Get the current access token (from OAuth or PAT).
 */
export async function getToken(): Promise<string | null> {
  const state = await getAuthState();
  return state.token;
}

/**
 * Check if OAuth is enabled.
 */
export async function isOAuthEnabled(): Promise<boolean> {
  const result = await chrome.storage.local.get([AUTH_KEYS.OAUTH_ENABLED]);
  return result[AUTH_KEYS.OAUTH_ENABLED] === true;
}

/**
 * Enable or disable OAuth.
 */
export async function setOAuthEnabled(enabled: boolean): Promise<void> {
  await chrome.storage.local.set({ [AUTH_KEYS.OAUTH_ENABLED]: enabled });
}

/**
 * Save a PAT token.
 */
export async function savePATToken(token: string): Promise<void> {
  await chrome.storage.local.set({ [AUTH_KEYS.PAT_TOKEN]: token });
}

/**
 * Clear PAT token.
 */
export async function clearPATToken(): Promise<void> {
  await chrome.storage.local.remove([AUTH_KEYS.PAT_TOKEN]);
}

/**
 * Save OAuth tokens.
 */
export async function saveOAuthTokens(
  accessToken: string,
  user: string,
  refreshToken?: string,
  expiresAt?: number
): Promise<void> {
  const data: Record<string, unknown> = {
    [AUTH_KEYS.OAUTH_TOKEN]: accessToken,
    [AUTH_KEYS.OAUTH_USER]: user,
    [AUTH_KEYS.OAUTH_ENABLED]: true,
  };

  if (refreshToken) {
    data[AUTH_KEYS.OAUTH_REFRESH_TOKEN] = refreshToken;
  }

  if (expiresAt) {
    data[AUTH_KEYS.OAUTH_EXPIRY] = expiresAt;
  }

  await chrome.storage.local.set(data);
}

/**
 * Clear OAuth tokens.
 */
export async function clearOAuthTokens(): Promise<void> {
  await chrome.storage.local.remove([
    AUTH_KEYS.OAUTH_TOKEN,
    AUTH_KEYS.OAUTH_REFRESH_TOKEN,
    AUTH_KEYS.OAUTH_EXPIRY,
    AUTH_KEYS.OAUTH_USER,
  ]);
}

/**
 * Clear all authentication data.
 */
export async function clearAllAuth(): Promise<void> {
  await chrome.storage.local.remove([
    AUTH_KEYS.PAT_TOKEN,
    AUTH_KEYS.OAUTH_TOKEN,
    AUTH_KEYS.OAUTH_REFRESH_TOKEN,
    AUTH_KEYS.OAUTH_EXPIRY,
    AUTH_KEYS.OAUTH_USER,
  ]);
}

/**
 * Validate a token with GitHub API.
 */
export async function validateToken(
  token: string,
  apiBaseUrl = 'https://api.github.com'
): Promise<TokenValidationResult> {
  try {
    const response = await fetch(`${apiBaseUrl}/user`, {
      headers: {
        Authorization: `token ${token}`,
        Accept: 'application/vnd.github.v3+json',
      },
    });

    if (response.ok) {
      const user: GitHubUser = await response.json();
      return { valid: true, user: user.login };
    }

    if (response.status === 401) {
      return { valid: false, error: 'Invalid or expired token' };
    }

    return { valid: false, error: `GitHub API error: ${response.status}` };
  } catch (error) {
    return { valid: false, error: (error as Error).message };
  }
}

/**
 * Check if a PAT has the correct format.
 */
export function isValidPATFormat(token: string): boolean {
  return token.startsWith('ghp_') || token.startsWith('github_pat_');
}
