// @file - Content Script
// Handles trigger detection and autocomplete UI

import {
  // Types
  type FileInfo,
  type ScoredFile,
  type GetFilesMessage,
  type GetFilesResponse,
  type ExtensionSettings,
  // Utils
  scoreFiles,
  escapeHtml,
  buildMarkdownLink,
  // UI
  isDarkMode,
  getRepoInfoFromPage,
  getBranchFromPage,
  getCursorPosition,
  renderFileList,
  renderLoading,
  renderError,
  renderNoMatches,
  DEFAULT_CONFIG,
  // Settings
  getSettings,
  DEFAULT_SETTINGS,
} from 'atfile-core';

(function () {
  'use strict';

  // State
  let dropdown: HTMLDivElement | null = null;
  let selectedIndex = 0;
  let currentFiles: ScoredFile[] = [];
  let allFiles: FileInfo[] = [];
  let currentQuery = '';
  let triggerPosition: number | null = null;
  let activeTextarea: HTMLTextAreaElement | null = null;

  // Settings
  let settings: ExtensionSettings = {
    trigger: DEFAULT_SETTINGS.trigger,
    hideGitHubMentions: DEFAULT_SETTINGS.hideGitHubMentions,
  };

  // Escape special regex characters in the trigger pattern
  function escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Build trigger regex from settings
  function buildTriggerRegex(): RegExp {
    const escaped = escapeRegex(settings.trigger);
    return new RegExp(`${escaped}([^\\s]*)$`);
  }

  // Create dropdown element
  function createDropdown(): HTMLDivElement {
    const div = document.createElement('div');
    div.className = 'at-file-dropdown' + (isDarkMode() ? ' dark' : '');
    div.innerHTML = `
      <div class="at-file-dropdown-header">Files matching your search</div>
      <div class="at-file-dropdown-content">
        ${renderLoading()}
      </div>
    `;
    document.body.appendChild(div);
    return div;
  }

  // Position dropdown near cursor
  function positionDropdown(textarea: HTMLTextAreaElement): void {
    if (!dropdown) return;

    const { left: cursorLeft, top: cursorTop } = getCursorPosition(textarea);

    let left = cursorLeft;
    let top = cursorTop;

    // Adjust if dropdown would go off-screen
    const dropdownWidth = 350;
    const dropdownHeight = 300;

    if (left + dropdownWidth > window.innerWidth) {
      left = window.innerWidth - dropdownWidth - 20;
    }

    if (left < 10) {
      left = 10;
    }

    if (top + dropdownHeight > window.innerHeight) {
      // Show above the cursor instead
      const textareaRect = textarea.getBoundingClientRect();
      top = textareaRect.top - dropdownHeight - 5;
    }

    dropdown.style.left = left + window.scrollX + 'px';
    dropdown.style.top = top + window.scrollY + 'px';
  }

  // Render dropdown content
  function renderDropdownContent(query: string): void {
    if (!dropdown) return;

    const content = dropdown.querySelector('.at-file-dropdown-content');
    if (!content) return;

    if (allFiles.length === 0) {
      content.innerHTML = renderError('No files found');
      return;
    }

    // Score and filter files
    const scored = scoreFiles(allFiles, query);
    currentFiles = scored.slice(0, 20);

    if (currentFiles.length === 0) {
      content.innerHTML = renderNoMatches(query);
      return;
    }

    content.innerHTML = renderFileList(currentFiles, selectedIndex);

    // Add click handlers
    content.querySelectorAll('.at-file-dropdown-item').forEach(item => {
      item.addEventListener('click', () => {
        const index = parseInt((item as HTMLElement).dataset.index || '0');
        selectFile(index);
      });
    });
  }

  // Select a file and insert link
  function selectFile(index: number): void {
    if (index < 0 || index >= currentFiles.length) return;

    const file = currentFiles[index];
    const repoInfo = getRepoInfoFromPage();
    const branch = getBranchFromPage();

    if (!repoInfo || !activeTextarea || triggerPosition === null) return;

    const markdownLink = buildMarkdownLink(
      DEFAULT_CONFIG.webBaseUrl,
      repoInfo.owner,
      repoInfo.repo,
      branch,
      file.path
    );

    // Replace @/query with the markdown link
    const text = activeTextarea.value;
    const beforeTrigger = text.substring(0, triggerPosition);
    const afterCursor = text.substring(activeTextarea.selectionStart);

    activeTextarea.value = beforeTrigger + markdownLink + afterCursor;

    // Set cursor position after the inserted link
    const newPosition = beforeTrigger.length + markdownLink.length;
    activeTextarea.selectionStart = newPosition;
    activeTextarea.selectionEnd = newPosition;

    // Trigger input event for GitHub to recognize the change
    activeTextarea.dispatchEvent(new Event('input', { bubbles: true }));

    hideDropdown();
  }

  // Show dropdown
  function showDropdown(textarea: HTMLTextAreaElement): void {
    if (!dropdown) {
      dropdown = createDropdown();
    }

    dropdown.style.display = 'block';
    dropdown.className = 'at-file-dropdown' + (isDarkMode() ? ' dark' : '');
    positionDropdown(textarea);

    // Hide GitHub's native mentions dropdown if enabled
    hideGitHubMentionsDropdown();
    startGitHubDropdownObserver();

    // If we already have files, render immediately
    if (allFiles.length > 0) {
      renderDropdownContent(currentQuery);
      return;
    }

    // Fetch files
    const repoInfo = getRepoInfoFromPage();
    const branch = getBranchFromPage();

    if (repoInfo) {
      const message: GetFilesMessage = {
        type: 'getFiles',
        owner: repoInfo.owner,
        repo: repoInfo.repo,
        branch: branch,
      };

      chrome.runtime.sendMessage(message, (response: GetFilesResponse) => {
        if (response && response.files) {
          allFiles = response.files;
          renderDropdownContent(currentQuery);
        } else if (response && response.error) {
          const content = dropdown?.querySelector('.at-file-dropdown-content');
          if (content) {
            content.innerHTML = renderError(response.error);
          }
        }
      });
    }
  }

  // Hide dropdown
  function hideDropdown(): void {
    if (dropdown) {
      dropdown.style.display = 'none';
    }
    currentQuery = '';
    triggerPosition = null;
    activeTextarea = null;
    selectedIndex = 0;
    // Don't clear allFiles - keep cache for next trigger

    // Restore GitHub's native mentions dropdown and stop observer
    stopGitHubDropdownObserver();
    restoreGitHubMentionsDropdown();
  }

  // Update selection
  function updateSelection(newIndex: number): void {
    if (newIndex < 0) newIndex = currentFiles.length - 1;
    if (newIndex >= currentFiles.length) newIndex = 0;

    selectedIndex = newIndex;

    if (dropdown) {
      const items = dropdown.querySelectorAll('.at-file-dropdown-item');
      items.forEach((item, index) => {
        item.classList.toggle('selected', index === selectedIndex);
      });

      // Scroll selected item into view
      const selectedItem = items[selectedIndex];
      if (selectedItem) {
        selectedItem.scrollIntoView({ block: 'nearest' });
      }
    }
  }

  // Check if we should show dropdown
  function checkForTrigger(textarea: HTMLTextAreaElement): boolean {
    const text = textarea.value;
    const cursorPos = textarea.selectionStart;

    // Look for trigger pattern before cursor
    const textBeforeCursor = text.substring(0, cursorPos);
    const triggerRegex = buildTriggerRegex();
    const triggerMatch = textBeforeCursor.match(triggerRegex);

    if (triggerMatch) {
      const query = triggerMatch[1];
      const newTriggerPosition = cursorPos - triggerMatch[0].length;

      // Check if we need to fetch new files (different context)
      const repoInfo = getRepoInfoFromPage();
      const currentRepoKey = repoInfo ? `${repoInfo.owner}/${repoInfo.repo}` : '';

      if (triggerPosition !== newTriggerPosition || activeTextarea !== textarea) {
        // New trigger, reset state
        triggerPosition = newTriggerPosition;
        activeTextarea = textarea;
        selectedIndex = 0;
      }

      currentQuery = query;
      showDropdown(textarea);

      // Re-render with new query if we have files
      if (allFiles.length > 0) {
        renderDropdownContent(query);
      }

      return true;
    }

    return false;
  }

  // Handle input events
  function handleInput(e: Event): void {
    const textarea = e.target as HTMLTextAreaElement;

    if (!checkForTrigger(textarea)) {
      hideDropdown();
    }
  }

  // Handle keydown events
  function handleKeydown(e: KeyboardEvent): void {
    if (!dropdown || dropdown.style.display === 'none') {
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        updateSelection(selectedIndex + 1);
        break;

      case 'ArrowUp':
        e.preventDefault();
        updateSelection(selectedIndex - 1);
        break;

      case 'Enter':
      case 'Tab':
        if (currentFiles.length > 0) {
          e.preventDefault();
          selectFile(selectedIndex);
        }
        break;

      case 'Escape':
        e.preventDefault();
        hideDropdown();
        break;
    }
  }

  // GitHub's mention dropdown selectors (updated for 2026)
  const GITHUB_DROPDOWN_SELECTORS = [
    '.suggester-container',
    '.suggester',
    '.suggestions',
    '[data-suggester-type="mention"]',
    '[data-suggester-type]',
    '.autocomplete-results',
    '.Popover-message',
    'text-expander-menu',
    '.text-expander-popover',
  ];

  // Hide GitHub's native mentions dropdown
  function hideGitHubMentionsDropdown(): void {
    if (!settings.hideGitHubMentions) return;

    for (const selector of GITHUB_DROPDOWN_SELECTORS) {
      const elements = document.querySelectorAll(selector);
      for (const el of elements) {
        (el as HTMLElement).style.setProperty('display', 'none', 'important');
        (el as HTMLElement).style.setProperty('visibility', 'hidden', 'important');
      }
    }
  }

  // Restore GitHub's native mentions dropdown
  function restoreGitHubMentionsDropdown(): void {
    for (const selector of GITHUB_DROPDOWN_SELECTORS) {
      const elements = document.querySelectorAll(selector);
      for (const el of elements) {
        (el as HTMLElement).style.removeProperty('display');
        (el as HTMLElement).style.removeProperty('visibility');
      }
    }
  }

  // MutationObserver to catch GitHub's dynamically added dropdowns
  let githubDropdownObserver: MutationObserver | null = null;

  function startGitHubDropdownObserver(): void {
    if (!settings.hideGitHubMentions || githubDropdownObserver) return;

    githubDropdownObserver = new MutationObserver((mutations) => {
      if (!dropdown || dropdown.style.display === 'none') return;

      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node instanceof HTMLElement) {
            // Check if added node matches our selectors
            for (const selector of GITHUB_DROPDOWN_SELECTORS) {
              if (node.matches(selector) || node.querySelector(selector)) {
                hideGitHubMentionsDropdown();
                return;
              }
            }
          }
        }
      }
    });

    githubDropdownObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  function stopGitHubDropdownObserver(): void {
    if (githubDropdownObserver) {
      githubDropdownObserver.disconnect();
      githubDropdownObserver = null;
    }
  }

  // Load settings from storage
  async function loadSettings(): Promise<void> {
    settings = await getSettings();
    console.log('[@file] Settings loaded:', settings);
  }

  // Initialize
  async function init(): Promise<void> {
    // Load settings first
    await loadSettings();

    // Listen for messages from popup/background
    chrome.runtime.onMessage.addListener((message) => {
      if (message.type === 'settingsUpdated') {
        loadSettings();
      }
      if (message.type === 'authChanged') {
        // Clear cached files so next trigger re-fetches with new auth
        allFiles = [];
        console.log('[@file] Auth changed, cache cleared');
      }
    });

    // Listen for input and keydown on textareas
    document.addEventListener('input', e => {
      if ((e.target as Element).matches('textarea, [contenteditable="true"]')) {
        handleInput(e);
      }
    });

    document.addEventListener('keydown', e => {
      if ((e.target as Element).matches('textarea, [contenteditable="true"]')) {
        handleKeydown(e);
      }
    });

    // Hide dropdown when clicking outside
    document.addEventListener('click', e => {
      if (dropdown && !dropdown.contains(e.target as Node) && e.target !== activeTextarea) {
        hideDropdown();
      }
    });

    // Handle scroll to reposition dropdown
    document.addEventListener(
      'scroll',
      () => {
        if (dropdown && dropdown.style.display !== 'none' && activeTextarea) {
          positionDropdown(activeTextarea);
        }
      },
      true
    );

    console.log('[@file] Content script loaded');
  }

  // Wait for DOM to be ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
