# Privacy Policy

**Last updated**: January 2026

## Overview

The @file extension ("the extension") helps you reference files in GitHub comments. This policy explains what data we collect and how we use it.

## Data Collection

### What we store locally

The extension stores the following data in your browser's local storage:

- **GitHub Personal Access Token**: If you choose to authenticate with a PAT, it's stored locally in Chrome's `chrome.storage.local`. This never leaves your browser except to authenticate with GitHub's API.
- **File tree cache**: To avoid hitting GitHub's API rate limits, we cache the list of files in repositories you access. This cache expires after 5 minutes.

### What we send to external services

- **GitHub API requests**: When you use the extension, it makes requests to GitHub's API (`api.github.com`) to fetch file lists. These requests include your authentication token and are subject to [GitHub's Privacy Policy](https://docs.github.com/en/site-policy/privacy-policies/github-privacy-statement).

### What we don't do

- We don't collect analytics or usage data
- We don't track which repositories you access
- We don't send data to any servers other than GitHub
- We don't sell or share any data with third parties

## Permissions

The extension requires these permissions:

| Permission | Why we need it |
|------------|----------------|
| `github.com` host access | To inject the autocomplete UI into GitHub pages |
| `api.github.com` host access | To fetch file lists from the GitHub API |
| `storage` | To save your authentication token locally |

## Data Security

- Your GitHub token is stored only in your browser's local storage
- We use HTTPS for all API requests
- We request only the minimum necessary token scopes

## Your Rights

You can:
- **View your stored data**: Check `chrome://extensions` → @file → Details → "Site access" and storage
- **Delete your data**: Remove the extension or clear its storage in Chrome settings
- **Revoke access**: Delete your GitHub PAT at any time in [GitHub settings](https://github.com/settings/tokens)

## Changes to This Policy

We'll update this page if our practices change. Check the "Last updated" date at the top.

## Contact

Questions? Open an issue on [GitHub](https://github.com/camolechowski/atfile/issues).
