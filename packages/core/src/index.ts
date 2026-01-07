// =============================================================================
// @file core - Shared types, utilities, and components
// =============================================================================

// Types
export * from './types';

// Utilities
export {
  fuzzyMatch,
  groupConsecutiveMatches,
  scoreFiles,
  escapeHtml,
  highlightMatches,
  getRepoInfoFromUrl,
  getPRNumberFromUrl,
  buildFileUrl,
  buildMarkdownLink,
  FileCache,
} from './utils';

// GitHub API
export {
  GitHubClient,
  GitHubAPIError,
  fetchFilesWithStrategy,
  type GitHubClientOptions,
  type FetchStrategy,
  type FetchOptions,
} from './github';

// UI Utilities
export {
  isDarkMode,
  getRepoInfoFromPage,
  getPRNumberFromPage,
  getBranchFromPage,
  getCursorPosition,
  renderFileList,
  renderLoading,
  renderError,
  renderNoMatches,
  type DropdownOptions,
} from './ui';

// Authentication
export {
  AUTH_KEYS,
  getAuthState,
  getToken,
  isOAuthEnabled,
  setOAuthEnabled,
  savePATToken,
  clearPATToken,
  saveOAuthTokens,
  clearOAuthTokens,
  clearAllAuth,
  validateToken,
  isValidPATFormat,
  // Device Flow
  startDeviceFlow,
  pollDeviceFlowToken,
  type AuthState,
  type OAuthConfig,
  type DeviceCodeResponse,
  type DeviceFlowPollResult,
} from './auth';

// Settings
export {
  SETTINGS_KEYS,
  DEFAULT_SETTINGS,
  getSettings,
  saveSettings,
  type ExtensionSettings,
} from './auth';
