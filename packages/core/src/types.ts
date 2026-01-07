// =============================================================================
// GitHub API Types
// =============================================================================

export interface GitHubTreeItem {
  path: string;
  mode: string;
  type: 'blob' | 'tree';
  sha: string;
  size?: number;
  url: string;
}

export interface GitHubTreeResponse {
  sha: string;
  url: string;
  tree: GitHubTreeItem[];
  truncated: boolean;
}

export interface GitHubUser {
  login: string;
  id: number;
  avatar_url: string;
  name?: string;
}

export interface GitHubPRFile {
  sha: string;
  filename: string;
  status: 'added' | 'removed' | 'modified' | 'renamed' | 'copied' | 'changed' | 'unchanged';
  additions: number;
  deletions: number;
  changes: number;
  patch?: string;
}

export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  default_branch: string;
  size: number; // Size in KB
}

// =============================================================================
// Internal Types
// =============================================================================

export interface FileInfo {
  path: string;
  sha: string;
}

export interface RepoInfo {
  owner: string;
  repo: string;
}

export interface PRInfo {
  owner: string;
  repo: string;
  number: number;
  headBranch: string;
  baseBranch: string;
}

export interface CacheEntry {
  files: FileInfo[];
  timestamp: number;
}

export interface ScoredFile extends FileInfo {
  fileName: string;
  score: number;
  matches: number[];
  /** Whether this file is part of the current PR diff */
  inPRDiff?: boolean;
}

export interface MatchRange {
  start: number;
  end: number;
}

export interface FuzzyMatchResult {
  score: number;
  matches: number[];
}

// =============================================================================
// Extension Message Types
// =============================================================================

export interface GetFilesMessage {
  type: 'getFiles';
  owner: string;
  repo: string;
  branch: string;
  prNumber?: number;
}

export interface ClearCacheMessage {
  type: 'clearCache';
}

export interface SearchFilesMessage {
  type: 'searchFiles';
  owner: string;
  repo: string;
  query: string;
}

export type ExtensionMessage =
  | GetFilesMessage
  | ClearCacheMessage
  | SearchFilesMessage;

export interface GetFilesResponse {
  files?: FileInfo[];
  error?: string;
}

export interface ClearCacheResponse {
  success: boolean;
}

export interface SearchFilesResponse {
  files?: FileInfo[];
  error?: string;
}

// =============================================================================
// Authentication Types
// =============================================================================

export interface TokenValidationResult {
  valid: boolean;
  user?: string;
  error?: string;
}

export interface AuthConfig {
  type: 'pat' | 'oauth';
  token: string;
  refreshToken?: string;
  expiresAt?: number;
}

// =============================================================================
// Configuration Types
// =============================================================================

export interface ExtensionConfig {
  /** GitHub API base URL (for enterprise support) */
  apiBaseUrl: string;
  /** GitHub web base URL */
  webBaseUrl: string;
  /** Cache TTL in milliseconds */
  cacheTTL: number;
  /** Max files to fetch via tree API before falling back to search */
  maxTreeFiles: number;
  /** Whether to prefer PR-scoped files */
  preferPRFiles: boolean;
}

export const DEFAULT_CONFIG: ExtensionConfig = {
  apiBaseUrl: 'https://api.github.com',
  webBaseUrl: 'https://github.com',
  cacheTTL: 5 * 60 * 1000, // 5 minutes
  maxTreeFiles: 5000,
  preferPRFiles: true,
};
