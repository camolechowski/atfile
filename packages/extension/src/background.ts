// @file - Background Service Worker
// Handles GitHub API calls and caching with dual auth support (OAuth + PAT fallback)

import {
  GitHubClient,
  FileCache,
  type FileInfo,
  type ExtensionMessage,
  type GetFilesResponse,
  type ClearCacheResponse,
  DEFAULT_CONFIG,
  getToken,
  getAuthState,
  AUTH_KEYS,
  startDeviceFlow,
  pollDeviceFlowToken,
  validateToken,
  saveOAuthTokens,
  type DeviceCodeResponse,
} from 'atfile-core';

// OAuth Client ID
const GITHUB_CLIENT_ID = 'Ov23liQZDfpcJodYbSGO';

// Device flow state
let deviceFlowActive = false;
let currentDeviceCode: DeviceCodeResponse | null = null;

// Cache for file trees
const cache = new FileCache(DEFAULT_CONFIG.cacheTTL);

// Create GitHub client with current token (OAuth or PAT)
async function createClient(): Promise<GitHubClient> {
  const token = await getToken();
  if (!token) {
    const state = await getAuthState();
    if (state.authMethod === null) {
      throw new Error('Not authenticated. Click the extension icon to sign in or add a token.');
    }
    throw new Error('Authentication token missing. Please re-authenticate.');
  }
  return new GitHubClient({ token });
}

// Fetch file tree from GitHub API
async function fetchFileTree(owner: string, repo: string, branch: string): Promise<FileInfo[]> {
  // Check cache first
  const cached = cache.get(owner, repo, branch);
  if (cached) {
    return cached;
  }

  const client = await createClient();
  const files = await client.getFileTree(owner, repo, branch);

  // Cache the result
  cache.set(owner, repo, branch, files);

  return files;
}

// Handle messages from content script
chrome.runtime.onMessage.addListener(
  (
    request: ExtensionMessage,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: GetFilesResponse | ClearCacheResponse) => void
  ): boolean => {
    if (request.type === 'getFiles') {
      fetchFileTree(request.owner, request.repo, request.branch)
        .then(files => sendResponse({ files }))
        .catch((error: Error) => sendResponse({ error: error.message }));

      // Return true to indicate async response
      return true;
    }

    if (request.type === 'clearCache') {
      cache.clear();
      sendResponse({ success: true });
      return false;
    }

    return false;
  }
);

// Clear cache when any auth token changes
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local') {
    const authKeys = [AUTH_KEYS.PAT_TOKEN, AUTH_KEYS.OAUTH_TOKEN];
    if (authKeys.some(key => key in changes)) {
      cache.clear();
    }
  }
});

// =============================================================================
// Device Flow OAuth (runs in background so it persists when popup closes)
// =============================================================================

interface DeviceFlowState {
  active: boolean;
  userCode?: string;
  verificationUri?: string;
  error?: string;
  success?: boolean;
  username?: string;
}

let deviceFlowState: DeviceFlowState = { active: false };

async function startBackgroundDeviceFlow(): Promise<DeviceFlowState> {
  if (deviceFlowActive) {
    return deviceFlowState;
  }

  try {
    deviceFlowActive = true;
    currentDeviceCode = await startDeviceFlow(GITHUB_CLIENT_ID);

    deviceFlowState = {
      active: true,
      userCode: currentDeviceCode.user_code,
      verificationUri: currentDeviceCode.verification_uri,
    };

    // Start polling in the background
    pollForTokenInBackground(currentDeviceCode);

    return deviceFlowState;
  } catch (error) {
    deviceFlowActive = false;
    deviceFlowState = {
      active: false,
      error: (error as Error).message,
    };
    return deviceFlowState;
  }
}

async function pollForTokenInBackground(deviceCode: DeviceCodeResponse): Promise<void> {
  const pollInterval = (deviceCode.interval || 5) * 1000;
  const expiresAt = Date.now() + (deviceCode.expires_in * 1000);

  while (deviceFlowActive && Date.now() < expiresAt) {
    await new Promise(resolve => setTimeout(resolve, pollInterval));

    if (!deviceFlowActive) break;

    try {
      const result = await pollDeviceFlowToken(GITHUB_CLIENT_ID, deviceCode.device_code);

      if (result.status === 'success') {
        const validation = await validateToken(result.token);

        if (validation.valid && validation.user) {
          await saveOAuthTokens(result.token, validation.user);
          cache.clear();

          deviceFlowState = {
            active: false,
            success: true,
            username: validation.user,
          };
          deviceFlowActive = false;
          currentDeviceCode = null;

          // Notify all GitHub tabs that auth changed
          notifyContentScriptsAuthChanged();

          console.log('[@file] OAuth successful for', validation.user);
          return;
        } else {
          throw new Error('Token validation failed');
        }
      }

      if (result.status === 'error') {
        throw new Error(result.error);
      }

      // status === 'pending', continue polling
    } catch (error) {
      deviceFlowState = {
        active: false,
        error: (error as Error).message,
      };
      deviceFlowActive = false;
      currentDeviceCode = null;
      return;
    }
  }

  // Timed out
  if (deviceFlowActive) {
    deviceFlowState = {
      active: false,
      error: 'Sign in timed out. Please try again.',
    };
    deviceFlowActive = false;
    currentDeviceCode = null;
  }
}

function cancelBackgroundDeviceFlow(): void {
  deviceFlowActive = false;
  currentDeviceCode = null;
  deviceFlowState = { active: false };
}

function getDeviceFlowState(): DeviceFlowState {
  return deviceFlowState;
}

// Handle device flow messages from popup
chrome.runtime.onMessage.addListener(
  (request, _sender, sendResponse) => {
    if (request.type === 'startDeviceFlow') {
      startBackgroundDeviceFlow().then(sendResponse);
      return true;
    }

    if (request.type === 'getDeviceFlowState') {
      sendResponse(getDeviceFlowState());
      return false;
    }

    if (request.type === 'cancelDeviceFlow') {
      cancelBackgroundDeviceFlow();
      sendResponse({ success: true });
      return false;
    }

    return false;
  }
);

// Notify all GitHub tabs that auth state changed
function notifyContentScriptsAuthChanged(): void {
  chrome.tabs.query({ url: '*://github.com/*' }, (tabs) => {
    for (const tab of tabs) {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, { type: 'authChanged' }).catch(() => {
          // Tab might not have content script loaded, ignore
        });
      }
    }
  });
}

console.log('[@file] Background service worker loaded');
