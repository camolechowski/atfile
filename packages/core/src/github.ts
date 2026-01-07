// =============================================================================
// GitHub API Client
// =============================================================================

import type {
  FileInfo,
  GitHubTreeResponse,
  GitHubUser,
  GitHubPRFile,
  GitHubRepo,
  TokenValidationResult,
  ExtensionConfig,
  DEFAULT_CONFIG,
} from './types';

export interface GitHubClientOptions {
  token: string;
  baseUrl?: string;
}

/**
 * GitHub API client for fetching repository data.
 */
export class GitHubClient {
  private token: string;
  private baseUrl: string;

  constructor(options: GitHubClientOptions) {
    this.token = options.token;
    this.baseUrl = options.baseUrl || 'https://api.github.com';
  }

  private async fetch<T>(path: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers: {
        'Authorization': `token ${this.token}`,
        'Accept': 'application/vnd.github.v3+json',
        ...options.headers,
      },
    });

    if (!response.ok) {
      throw new GitHubAPIError(response.status, await response.text());
    }

    return response.json();
  }

  /**
   * Validates the token and returns user info.
   */
  async validateToken(): Promise<TokenValidationResult> {
    try {
      const user = await this.fetch<GitHubUser>('/user');
      return { valid: true, user: user.login };
    } catch (error) {
      if (error instanceof GitHubAPIError) {
        return { valid: false, error: error.message };
      }
      return { valid: false, error: (error as Error).message };
    }
  }

  /**
   * Gets repository info.
   */
  async getRepo(owner: string, repo: string): Promise<GitHubRepo> {
    return this.fetch<GitHubRepo>(`/repos/${owner}/${repo}`);
  }

  /**
   * Fetches the full file tree for a branch.
   * Note: This may be truncated for large repos (>100k files).
   */
  async getFileTree(owner: string, repo: string, branch: string): Promise<FileInfo[]> {
    const data = await this.fetch<GitHubTreeResponse>(
      `/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`
    );

    if (data.truncated) {
      console.warn(`[GitHubClient] Tree truncated for ${owner}/${repo}@${branch}`);
    }

    return data.tree
      .filter(item => item.type === 'blob')
      .map(item => ({
        path: item.path,
        sha: item.sha,
      }));
  }

  /**
   * Fetches files changed in a PR.
   */
  async getPRFiles(owner: string, repo: string, prNumber: number): Promise<FileInfo[]> {
    const files = await this.fetch<GitHubPRFile[]>(
      `/repos/${owner}/${repo}/pulls/${prNumber}/files`
    );

    return files.map(file => ({
      path: file.filename,
      sha: file.sha,
    }));
  }

  /**
   * Searches for files by name in a repo.
   * Uses the GitHub Code Search API.
   * Rate limited: 30 requests/minute authenticated.
   */
  async searchFiles(owner: string, repo: string, query: string): Promise<FileInfo[]> {
    const searchQuery = encodeURIComponent(`filename:${query} repo:${owner}/${repo}`);
    const data = await this.fetch<{ items: Array<{ path: string; sha: string }> }>(
      `/search/code?q=${searchQuery}&per_page=20`
    );

    return data.items.map(item => ({
      path: item.path,
      sha: item.sha,
    }));
  }
}

/**
 * Custom error for GitHub API errors.
 */
export class GitHubAPIError extends Error {
  constructor(
    public status: number,
    public body: string
  ) {
    let message: string;
    switch (status) {
      case 401:
        message = 'Invalid GitHub token. Please update your token in extension settings.';
        break;
      case 403:
        message = 'Rate limit exceeded or access forbidden. Please try again later.';
        break;
      case 404:
        message = 'Repository or branch not found.';
        break;
      case 422:
        message = 'Invalid request. The repository may be too large.';
        break;
      default:
        message = `GitHub API error: ${status}`;
    }
    super(message);
    this.name = 'GitHubAPIError';
  }
}

// =============================================================================
// File Fetching Strategies
// =============================================================================

export type FetchStrategy = 'tree' | 'search' | 'pr-only' | 'hybrid';

export interface FetchOptions {
  strategy?: FetchStrategy;
  maxTreeFiles?: number;
  prNumber?: number;
}

/**
 * Fetches files using the appropriate strategy based on repo size.
 */
export async function fetchFilesWithStrategy(
  client: GitHubClient,
  owner: string,
  repo: string,
  branch: string,
  options: FetchOptions = {}
): Promise<{ files: FileInfo[]; prFiles?: Set<string>; strategy: FetchStrategy }> {
  const { strategy = 'hybrid', maxTreeFiles = 5000, prNumber } = options;

  // If we have a PR number, always fetch PR files first
  let prFileSet: Set<string> | undefined;
  if (prNumber) {
    const prFiles = await client.getPRFiles(owner, repo, prNumber);
    prFileSet = new Set(prFiles.map(f => f.path));
  }

  // Determine strategy
  let effectiveStrategy = strategy;
  if (strategy === 'hybrid') {
    try {
      const repoInfo = await client.getRepo(owner, repo);
      // Rough heuristic: size in KB / 10 ≈ number of files
      const estimatedFiles = repoInfo.size / 10;
      effectiveStrategy = estimatedFiles > maxTreeFiles ? 'search' : 'tree';
    } catch {
      effectiveStrategy = 'tree'; // Fallback
    }
  }

  // Fetch based on strategy
  let files: FileInfo[];
  switch (effectiveStrategy) {
    case 'pr-only':
      if (!prNumber) {
        throw new Error('PR number required for pr-only strategy');
      }
      files = await client.getPRFiles(owner, repo, prNumber);
      break;

    case 'search':
      // For search strategy, we return empty initially
      // and rely on search-as-you-type
      files = prFileSet ? Array.from(prFileSet).map(path => ({ path, sha: '' })) : [];
      break;

    case 'tree':
    default:
      files = await client.getFileTree(owner, repo, branch);
      break;
  }

  return { files, prFiles: prFileSet, strategy: effectiveStrategy };
}
