// =============================================================================
// UI Utilities for Autocomplete Dropdown
// =============================================================================

import type { ScoredFile } from './types';
import { escapeHtml, highlightMatches } from './utils';

// =============================================================================
// Theme Detection
// =============================================================================

/**
 * Detects if GitHub is in dark mode.
 */
export function isDarkMode(): boolean {
  return (
    document.documentElement.getAttribute('data-color-mode') === 'dark' ||
    document.documentElement.getAttribute('data-dark-theme') === 'dark' ||
    document.querySelector('[data-color-mode="dark"]') !== null
  );
}

// =============================================================================
// Page Context Detection
// =============================================================================

/**
 * Extracts repo info from the current page URL.
 */
export function getRepoInfoFromPage(): { owner: string; repo: string } | null {
  const match = window.location.pathname.match(/^\/([^/]+)\/([^/]+)/);
  if (match) {
    return { owner: match[1], repo: match[2] };
  }
  return null;
}

/**
 * Extracts PR number from the current page URL.
 */
export function getPRNumberFromPage(): number | null {
  const match = window.location.pathname.match(/\/pull\/(\d+)/);
  return match ? parseInt(match[1], 10) : null;
}

/**
 * Gets the current branch from page context.
 */
export function getBranchFromPage(): string {
  // For PRs, try to get the head branch
  const prBranchElement = document.querySelector('.head-ref a, .head-ref span');
  if (prBranchElement && prBranchElement.textContent) {
    return prBranchElement.textContent.trim().split(':').pop() || 'main';
  }

  // For file views, get from branch selector
  const branchSelector = document.querySelector('[data-hotkey="w"] span.css-truncate-target');
  if (branchSelector && branchSelector.textContent) {
    return branchSelector.textContent.trim();
  }

  // Default to main
  return 'main';
}

// =============================================================================
// Cursor Position Utilities
// =============================================================================

/**
 * Calculates the cursor position within a textarea for dropdown positioning.
 */
export function getCursorPosition(textarea: HTMLTextAreaElement): { left: number; top: number } {
  const computed = window.getComputedStyle(textarea);
  const textareaRect = textarea.getBoundingClientRect();

  // Create a mirror div to calculate cursor position
  const mirror = document.createElement('div');

  // Copy styles that affect text layout
  const stylesToCopy = [
    'fontFamily', 'fontSize', 'fontWeight', 'fontStyle',
    'letterSpacing', 'textTransform', 'wordSpacing', 'textIndent',
    'lineHeight', 'paddingTop', 'paddingLeft', 'paddingRight',
    'paddingBottom', 'borderTopWidth', 'borderLeftWidth',
    'borderRightWidth', 'borderBottomWidth', 'boxSizing',
  ] as const;

  stylesToCopy.forEach(style => {
    (mirror.style as any)[style] = computed.getPropertyValue(
      style.replace(/([A-Z])/g, '-$1').toLowerCase()
    );
  });

  mirror.style.position = 'absolute';
  mirror.style.top = '0';
  mirror.style.left = '0';
  mirror.style.visibility = 'hidden';
  mirror.style.whiteSpace = 'pre-wrap';
  mirror.style.wordWrap = 'break-word';
  mirror.style.overflow = 'hidden';
  mirror.style.width = textarea.offsetWidth + 'px';
  mirror.style.height = 'auto';

  // Get text up to cursor
  const textBeforeCursor = textarea.value.substring(0, textarea.selectionStart);
  mirror.textContent = textBeforeCursor;

  // Add a span to mark cursor position
  const marker = document.createElement('span');
  marker.textContent = '\u200B'; // Zero-width space
  mirror.appendChild(marker);

  document.body.appendChild(mirror);

  // Get measurements while mirror is still in DOM
  const mirrorRect = mirror.getBoundingClientRect();
  const markerRect = marker.getBoundingClientRect();

  // Calculate offset within the mirror
  const offsetLeft = markerRect.left - mirrorRect.left;
  const offsetTop = markerRect.top - mirrorRect.top;

  document.body.removeChild(mirror);

  // Calculate final position relative to textarea
  const lineHeight = parseInt(computed.lineHeight) || parseInt(computed.fontSize) * 1.2;
  let left = textareaRect.left + offsetLeft;
  let top = textareaRect.top + offsetTop + lineHeight;

  // Account for textarea scroll
  top -= textarea.scrollTop;

  return { left, top };
}

// =============================================================================
// Dropdown Rendering
// =============================================================================

export interface DropdownOptions {
  maxResults?: number;
  showPath?: boolean;
  showPRBadge?: boolean;
}

const FILE_ICON_SVG = `<svg class="at-file-dropdown-item-icon" viewBox="0 0 16 16" fill="currentColor">
  <path d="M2 1.75C2 .784 2.784 0 3.75 0h6.586c.464 0 .909.184 1.237.513l2.914 2.914c.329.328.513.773.513 1.237v9.586A1.75 1.75 0 0 1 13.25 16h-9.5A1.75 1.75 0 0 1 2 14.25Zm1.75-.25a.25.25 0 0 0-.25.25v12.5c0 .138.112.25.25.25h9.5a.25.25 0 0 0 .25-.25V6h-2.75A1.75 1.75 0 0 1 9 4.25V1.5Zm6.75.062V4.25c0 .138.112.25.25.25h2.688l-.011-.013-2.914-2.914-.013-.011Z"/>
</svg>`;

/**
 * Renders the file list HTML for the dropdown.
 */
export function renderFileList(
  files: ScoredFile[],
  selectedIndex: number,
  options: DropdownOptions = {}
): string {
  const { maxResults = 20, showPath = true, showPRBadge = true } = options;

  const limitedFiles = files.slice(0, maxResults);

  if (limitedFiles.length === 0) {
    return '<div class="at-file-dropdown-empty">No files found</div>';
  }

  return limitedFiles
    .map(
      (file, index) => `
      <div class="at-file-dropdown-item${index === selectedIndex ? ' selected' : ''}${file.inPRDiff ? ' in-pr' : ''}" data-index="${index}">
        <div class="at-file-dropdown-item-name">
          ${FILE_ICON_SVG}
          <span class="at-file-dropdown-item-text">${highlightMatches(file.fileName, file.matches)}</span>
          ${showPRBadge && file.inPRDiff ? '<span class="at-file-pr-badge">PR</span>' : ''}
        </div>
        ${showPath ? `<div class="at-file-dropdown-item-path">${escapeHtml(file.path)}</div>` : ''}
      </div>
    `
    )
    .join('');
}

/**
 * Renders the loading state HTML.
 */
export function renderLoading(): string {
  return '<div class="at-file-dropdown-loading">Loading files...</div>';
}

/**
 * Renders an error state HTML.
 */
export function renderError(message: string): string {
  return `<div class="at-file-dropdown-empty">${escapeHtml(message)}</div>`;
}

/**
 * Renders the empty state HTML for a query with no matches.
 */
export function renderNoMatches(query: string): string {
  return `<div class="at-file-dropdown-empty">No files match "${escapeHtml(query)}"</div>`;
}
