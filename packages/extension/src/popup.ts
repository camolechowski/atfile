// @file - Popup Script
// Handles both OAuth (Device Flow) and PAT authentication

import {
  type ClearCacheMessage,
  getAuthState,
  savePATToken,
  clearPATToken,
  validateToken,
  isValidPATFormat,
  clearOAuthTokens,
  AUTH_KEYS,
  getSettings,
  saveSettings,
  DEFAULT_SETTINGS,
} from 'atfile-core';

// =============================================================================
// GitHub OAuth App Configuration
// =============================================================================
// To use OAuth, create a GitHub OAuth App at: https://github.com/settings/developers
// Enable "Device Flow" in the app settings, then paste your Client ID here.
// Leave empty to disable OAuth sign-in.
const GITHUB_CLIENT_ID = 'Ov23liQZDfpcJodYbSGO';

document.addEventListener('DOMContentLoaded', async () => {
  // ==========================================================================
  // Element References
  // ==========================================================================

  // Status bar
  const statusDot = document.getElementById('statusDot') as HTMLSpanElement;
  const statusText = document.getElementById('statusText') as HTMLSpanElement;
  const statusDiv = document.getElementById('status') as HTMLDivElement;

  // OAuth section - three states
  const oauthSection = document.getElementById('oauthSection') as HTMLDivElement;
  const oauthInitial = document.getElementById('oauthInitial') as HTMLDivElement;
  const oauthDeviceFlow = document.getElementById('oauthDeviceFlow') as HTMLDivElement;
  const oauthSignedIn = document.getElementById('oauthSignedIn') as HTMLDivElement;

  // OAuth elements
  const signInButton = document.getElementById('signIn') as HTMLButtonElement;
  const deviceCodeEl = document.getElementById('deviceCode') as HTMLDivElement;
  const deviceStatusEl = document.getElementById('deviceStatus') as HTMLDivElement;
  const cancelDeviceFlowButton = document.getElementById('cancelDeviceFlow') as HTMLButtonElement;
  const oauthUserName = document.getElementById('oauthUserName') as HTMLElement;
  const signOutButton = document.getElementById('signOut') as HTMLButtonElement;

  // PAT section
  const tokenInput = document.getElementById('token') as HTMLInputElement;
  const saveButton = document.getElementById('save') as HTMLButtonElement;

  // Settings section
  const triggerInput = document.getElementById('trigger') as HTMLInputElement;
  const hideGitHubMentionsCheckbox = document.getElementById('hideGitHubMentions') as HTMLInputElement;
  const saveSettingsButton = document.getElementById('saveSettings') as HTMLButtonElement;
  const usageTrigger = document.getElementById('usageTrigger') as HTMLElement;

  // Collapsible sections
  const authSection = document.getElementById('authSection') as HTMLDivElement;
  const authHeader = document.getElementById('authHeader') as HTMLDivElement;
  const authBadge = document.getElementById('authBadge') as HTMLSpanElement;
  const settingsSection = document.getElementById('settingsSection') as HTMLDivElement;
  const settingsHeader = document.getElementById('settingsHeader') as HTMLDivElement;

  // ==========================================================================
  // State
  // ==========================================================================
  // (Device flow state is managed by background script)

  // Storage key for collapse state
  const COLLAPSE_KEY = 'popupCollapseState';

  // ==========================================================================
  // Initialize (continued at end of file after all functions defined)
  // ==========================================================================

  // ==========================================================================
  // Helper Functions
  // ==========================================================================

  function showMessage(message: string, isError: boolean): void {
    statusDiv.textContent = message;
    statusDiv.className = 'status ' + (isError ? 'error' : 'success');
    statusDiv.style.display = 'block';

    if (!isError) {
      setTimeout(() => {
        statusDiv.style.display = 'none';
      }, 3000);
    }
  }

  function clearMessage(): void {
    statusDiv.style.display = 'none';
  }

  function notifyBackgroundCacheClear(): void {
    const message: ClearCacheMessage = { type: 'clearCache' };
    chrome.runtime.sendMessage(message);
  }

  // ==========================================================================
  // Collapsible Sections
  // ==========================================================================

  interface CollapseState {
    auth: boolean;
    settings: boolean;
  }

  async function loadCollapseState(): Promise<CollapseState> {
    const result = await chrome.storage.local.get([COLLAPSE_KEY]);
    return result[COLLAPSE_KEY] || { auth: false, settings: true };
  }

  async function saveCollapseState(state: CollapseState): Promise<void> {
    await chrome.storage.local.set({ [COLLAPSE_KEY]: state });
  }

  function setCollapsed(section: HTMLElement, collapsed: boolean): void {
    if (collapsed) {
      section.classList.add('collapsed');
    } else {
      section.classList.remove('collapsed');
    }
  }

  function toggleSection(section: HTMLElement): boolean {
    const isCollapsed = section.classList.toggle('collapsed');
    return isCollapsed;
  }

  async function initCollapsibleSections(): Promise<void> {
    const state = await loadCollapseState();

    // Apply initial state
    setCollapsed(authSection, state.auth);
    setCollapsed(settingsSection, state.settings);

    // Add click handlers
    authHeader.addEventListener('click', async () => {
      const isCollapsed = toggleSection(authSection);
      const currentState = await loadCollapseState();
      await saveCollapseState({ ...currentState, auth: isCollapsed });
    });

    settingsHeader.addEventListener('click', async () => {
      const isCollapsed = toggleSection(settingsSection);
      const currentState = await loadCollapseState();
      await saveCollapseState({ ...currentState, settings: isCollapsed });
    });
  }

  // ==========================================================================
  // Auth State Management
  // ==========================================================================

  async function refreshAuthState(): Promise<void> {
    const state = await getAuthState();

    // Hide OAuth section entirely if no client ID configured
    if (!GITHUB_CLIENT_ID) {
      oauthSection.style.display = 'none';
      // Also hide the "or" divider
      const divider = document.querySelector('.divider');
      if (divider) (divider as HTMLElement).style.display = 'none';
    } else {
      oauthSection.style.display = 'block';
    }

    // Update status indicator and auth badge
    if (state.isAuthenticated) {
      statusDot.className = 'dot configured';
      authBadge.style.display = 'inline';

      if (state.authMethod === 'oauth') {
        statusText.textContent = `Signed in as @${state.user}`;
        showOAuthState('signedIn', state.user || 'user');
      } else {
        statusText.textContent = 'Token configured';
        showOAuthState('initial');
      }

      // Auto-collapse auth section when authenticated
      const collapseState = await loadCollapseState();
      if (!collapseState.auth) {
        // Only auto-collapse if not already collapsed
        setCollapsed(authSection, true);
        await saveCollapseState({ ...collapseState, auth: true });
      }
    } else {
      statusDot.className = 'dot not-configured';
      statusText.textContent = 'Not authenticated';
      authBadge.style.display = 'none';
      showOAuthState('initial');

      // Expand auth section when not authenticated
      setCollapsed(authSection, false);
      const collapseState = await loadCollapseState();
      await saveCollapseState({ ...collapseState, auth: false });
    }

    // Load existing PAT into input
    const storage = await chrome.storage.local.get([AUTH_KEYS.PAT_TOKEN]);
    if (storage[AUTH_KEYS.PAT_TOKEN]) {
      tokenInput.value = storage[AUTH_KEYS.PAT_TOKEN];
    }
  }

  function showOAuthState(state: 'initial' | 'deviceFlow' | 'signedIn', username?: string): void {
    oauthInitial.style.display = state === 'initial' ? 'block' : 'none';
    oauthDeviceFlow.style.display = state === 'deviceFlow' ? 'block' : 'none';
    oauthSignedIn.style.display = state === 'signedIn' ? 'block' : 'none';

    if (state === 'signedIn' && username) {
      oauthUserName.textContent = `@${username}`;
    }
  }

  // ==========================================================================
  // Device Flow Implementation (delegates to background script)
  // ==========================================================================

  interface DeviceFlowState {
    active: boolean;
    userCode?: string;
    verificationUri?: string;
    error?: string;
    success?: boolean;
    username?: string;
  }

  async function startOAuthDeviceFlow(): Promise<void> {
    if (!GITHUB_CLIENT_ID) {
      showMessage('OAuth not configured. Please use a Personal Access Token.', true);
      return;
    }

    try {
      // Start device flow in background script
      const state: DeviceFlowState = await chrome.runtime.sendMessage({ type: 'startDeviceFlow' });

      if (state.error) {
        showMessage(`Failed to start sign in: ${state.error}`, true);
        return;
      }

      if (state.userCode) {
        deviceCodeEl.textContent = state.userCode;
        deviceStatusEl.innerHTML = '<span class="spinner"></span> Opening GitHub...';
        showOAuthState('deviceFlow');

        // Copy code to clipboard so user can paste it
        try {
          await navigator.clipboard.writeText(state.userCode);
          deviceStatusEl.innerHTML = '<span class="spinner"></span> Code copied! Paste it on the GitHub page...';
        } catch {
          deviceStatusEl.innerHTML = '<span class="spinner"></span> Enter the code above on GitHub...';
        }

        // Open GitHub device page in new tab
        // Note: This will close the popup, but polling continues in background
        chrome.tabs.create({
          url: state.verificationUri || 'https://github.com/login/device',
          active: true
        });

        // Start polling for status updates (will continue even if popup closes)
        pollDeviceFlowStatus();
      }
    } catch (error) {
      showOAuthState('initial');
      showMessage(`Failed to start sign in: ${(error as Error).message}`, true);
    }
  }

  async function pollDeviceFlowStatus(): Promise<void> {
    const checkInterval = 2000; // Check every 2 seconds

    const poll = async () => {
      try {
        const state: DeviceFlowState = await chrome.runtime.sendMessage({ type: 'getDeviceFlowState' });

        if (state.success && state.username) {
          // Auth succeeded!
          await refreshAuthState();
          showMessage(`Signed in as @${state.username}!`, false);
          return;
        }

        if (state.error) {
          showOAuthState('initial');
          showMessage(`Sign in failed: ${state.error}`, true);
          return;
        }

        if (state.active) {
          // Still waiting, continue polling
          setTimeout(poll, checkInterval);
        } else {
          // Flow ended without success or error (cancelled or timed out)
          showOAuthState('initial');
        }
      } catch (error) {
        showOAuthState('initial');
        showMessage(`Error checking sign in status: ${(error as Error).message}`, true);
      }
    };

    poll();
  }

  function cancelDeviceFlow(): void {
    chrome.runtime.sendMessage({ type: 'cancelDeviceFlow' });
    showOAuthState('initial');
  }

  // Check if there's an ongoing device flow when popup opens
  async function checkExistingDeviceFlow(): Promise<void> {
    try {
      const state: DeviceFlowState = await chrome.runtime.sendMessage({ type: 'getDeviceFlowState' });

      if (state.success && state.username) {
        // Auth completed while popup was closed
        await refreshAuthState();
        showMessage(`Signed in as @${state.username}!`, false);
      } else if (state.active && state.userCode) {
        // Flow is still in progress
        deviceCodeEl.textContent = state.userCode;
        deviceStatusEl.innerHTML = '<span class="spinner"></span> Waiting for authorization...';
        showOAuthState('deviceFlow');
        pollDeviceFlowStatus();
      }
    } catch (error) {
      // Background script might not be ready yet, ignore
    }
  }

  // ==========================================================================
  // Event Handlers - OAuth
  // ==========================================================================

  signInButton.addEventListener('click', () => {
    startOAuthDeviceFlow();
  });

  cancelDeviceFlowButton.addEventListener('click', () => {
    cancelDeviceFlow();
  });

  signOutButton.addEventListener('click', async () => {
    await clearOAuthTokens();
    notifyBackgroundCacheClear();
    showMessage('Signed out successfully', false);
    await refreshAuthState();
  });

  // ==========================================================================
  // Event Handlers - PAT
  // ==========================================================================

  saveButton.addEventListener('click', async () => {
    clearMessage();
    const token = tokenInput.value.trim();

    if (!token) {
      await clearPATToken();
      showMessage('Token removed', false);
      notifyBackgroundCacheClear();
      await refreshAuthState();
      return;
    }

    if (!isValidPATFormat(token)) {
      showMessage('Invalid token format. Token should start with "ghp_" or "github_pat_"', true);
      return;
    }

    saveButton.disabled = true;
    saveButton.textContent = 'Validating...';

    const validation = await validateToken(token);

    if (validation.valid) {
      await savePATToken(token);
      showMessage(`Token saved! Logged in as @${validation.user}`, false);
      notifyBackgroundCacheClear();
      await refreshAuthState();
    } else {
      showMessage(`Token validation failed: ${validation.error}`, true);
    }

    saveButton.disabled = false;
    saveButton.textContent = 'Save Token';
  });

  tokenInput.addEventListener('keypress', (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      saveButton.click();
    }
  });

  // ==========================================================================
  // Event Handlers - Settings
  // ==========================================================================

  async function loadSettings(): Promise<void> {
    const settings = await getSettings();
    triggerInput.value = settings.trigger;
    hideGitHubMentionsCheckbox.checked = settings.hideGitHubMentions;
    usageTrigger.textContent = settings.trigger;
  }

  triggerInput.addEventListener('input', () => {
    usageTrigger.textContent = triggerInput.value || DEFAULT_SETTINGS.trigger;
  });

  saveSettingsButton.addEventListener('click', async () => {
    clearMessage();
    const trigger = triggerInput.value.trim();

    if (!trigger) {
      showMessage('Trigger pattern cannot be empty', true);
      return;
    }

    if (trigger.length > 10) {
      showMessage('Trigger pattern is too long (max 10 characters)', true);
      return;
    }

    await saveSettings({
      trigger,
      hideGitHubMentions: hideGitHubMentionsCheckbox.checked,
    });

    // Notify content scripts to reload settings
    chrome.tabs.query({ url: '*://github.com/*' }, (tabs) => {
      for (const tab of tabs) {
        if (tab.id) {
          chrome.tabs.sendMessage(tab.id, { type: 'settingsUpdated' }).catch(() => {
            // Tab might not have content script loaded
          });
        }
      }
    });

    showMessage('Settings saved! Reload GitHub tabs to apply.', false);
  });

  // ==========================================================================
  // Run Initialization
  // ==========================================================================

  await initCollapsibleSections();
  await refreshAuthState();
  await loadSettings();
  await checkExistingDeviceFlow();
});
