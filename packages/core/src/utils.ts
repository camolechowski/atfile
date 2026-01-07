// =============================================================================
// Fuzzy Search Utilities
// =============================================================================

import type { FuzzyMatchResult, MatchRange, FileInfo, ScoredFile } from './types';

/**
 * Performs fuzzy matching of a query against text.
 * Returns match score and indices of matched characters.
 */
export function fuzzyMatch(query: string, text: string): FuzzyMatchResult | null {
  query = query.toLowerCase();
  text = text.toLowerCase();

  let queryIndex = 0;
  const matches: number[] = [];

  for (let i = 0; i < text.length && queryIndex < query.length; i++) {
    if (text[i] === query[queryIndex]) {
      matches.push(i);
      queryIndex++;
    }
  }

  if (queryIndex !== query.length) {
    return null;
  }

  // Score based on consecutive matches and position
  let score = 0;
  let lastIndex = -1;

  for (const index of matches) {
    if (lastIndex >= 0 && index === lastIndex + 1) {
      score += 10; // Consecutive bonus
    }
    if (index === 0) {
      score += 5; // Start of string bonus
    }
    score += 1;
    lastIndex = index;
  }

  return { score, matches };
}

/**
 * Groups consecutive match indices into ranges for efficient highlighting.
 */
export function groupConsecutiveMatches(matches: number[]): MatchRange[] {
  if (!matches || matches.length === 0) {
    return [];
  }

  const ranges: MatchRange[] = [];
  let rangeStart = matches[0];
  let rangeEnd = matches[0];

  for (let i = 1; i < matches.length; i++) {
    if (matches[i] === rangeEnd + 1) {
      rangeEnd = matches[i];
    } else {
      ranges.push({ start: rangeStart, end: rangeEnd });
      rangeStart = matches[i];
      rangeEnd = matches[i];
    }
  }
  ranges.push({ start: rangeStart, end: rangeEnd });

  return ranges;
}

/**
 * Scores and filters files based on fuzzy query match.
 */
export function scoreFiles(
  files: FileInfo[],
  query: string,
  prFiles?: Set<string>
): ScoredFile[] {
  const scored: ScoredFile[] = [];

  for (const file of files) {
    const fileName = file.path.split('/').pop() || file.path;
    const matchResult = fuzzyMatch(query, fileName);

    if (matchResult) {
      const inPRDiff = prFiles?.has(file.path) ?? false;
      scored.push({
        ...file,
        fileName,
        score: matchResult.score + (inPRDiff ? 100 : 0), // Boost PR files
        matches: matchResult.matches,
        inPRDiff,
      });
    }
  }

  // Sort by score descending
  scored.sort((a, b) => b.score - a.score);

  return scored;
}

// =============================================================================
// HTML Utilities
// =============================================================================

/**
 * Escapes HTML special characters.
 */
export function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/**
 * Highlights matched characters in text.
 * Wraps all text in spans for consistent inline rendering.
 */
export function highlightMatches(text: string, matches: number[]): string {
  if (!matches || matches.length === 0) {
    return '<span>' + escapeHtml(text) + '</span>';
  }

  const ranges = groupConsecutiveMatches(matches);
  let result = '';
  let lastIndex = 0;

  for (const range of ranges) {
    if (lastIndex < range.start) {
      result += '<span>' + escapeHtml(text.substring(lastIndex, range.start)) + '</span>';
    }
    result += '<span class="at-file-match">' + escapeHtml(text.substring(range.start, range.end + 1)) + '</span>';
    lastIndex = range.end + 1;
  }

  if (lastIndex < text.length) {
    result += '<span>' + escapeHtml(text.substring(lastIndex)) + '</span>';
  }

  return result;
}

// =============================================================================
// URL Utilities
// =============================================================================

/**
 * Extracts repo info from a GitHub URL.
 */
export function getRepoInfoFromUrl(url: string): { owner: string; repo: string } | null {
  const match = url.match(/github\.com\/([^/]+)\/([^/]+)/);
  if (match) {
    return { owner: match[1], repo: match[2] };
  }
  return null;
}

/**
 * Extracts PR number from a GitHub URL.
 */
export function getPRNumberFromUrl(url: string): number | null {
  const match = url.match(/\/pull\/(\d+)/);
  return match ? parseInt(match[1], 10) : null;
}

/**
 * Builds a GitHub file URL.
 */
export function buildFileUrl(
  baseUrl: string,
  owner: string,
  repo: string,
  branch: string,
  filePath: string,
  lineNumber?: number
): string {
  let url = `${baseUrl}/${owner}/${repo}/blob/${branch}/${filePath}`;
  if (lineNumber) {
    url += `#L${lineNumber}`;
  }
  return url;
}

/**
 * Builds a markdown link to a file.
 */
export function buildMarkdownLink(
  baseUrl: string,
  owner: string,
  repo: string,
  branch: string,
  filePath: string,
  lineNumber?: number
): string {
  const fileName = filePath.split('/').pop() || filePath;
  const url = buildFileUrl(baseUrl, owner, repo, branch, filePath, lineNumber);
  const displayName = lineNumber ? `${fileName}:${lineNumber}` : fileName;
  return `[${displayName}](${url})`;
}

// =============================================================================
// Cache Utilities
// =============================================================================

/**
 * Simple TTL cache for file trees.
 */
export class FileCache {
  private cache = new Map<string, { files: FileInfo[]; timestamp: number }>();
  private ttl: number;

  constructor(ttlMs: number = 5 * 60 * 1000) {
    this.ttl = ttlMs;
  }

  private makeKey(owner: string, repo: string, branch: string): string {
    return `${owner}/${repo}/${branch}`;
  }

  get(owner: string, repo: string, branch: string): FileInfo[] | null {
    const key = this.makeKey(owner, repo, branch);
    const entry = this.cache.get(key);

    if (!entry) return null;
    if (Date.now() - entry.timestamp > this.ttl) {
      this.cache.delete(key);
      return null;
    }

    return entry.files;
  }

  set(owner: string, repo: string, branch: string, files: FileInfo[]): void {
    const key = this.makeKey(owner, repo, branch);
    this.cache.set(key, { files, timestamp: Date.now() });
  }

  clear(): void {
    this.cache.clear();
  }
}
