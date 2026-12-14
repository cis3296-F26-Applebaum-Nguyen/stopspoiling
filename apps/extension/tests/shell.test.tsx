import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import App from '@/entrypoints/popup/App';
import { LOADED_ATTRIBUTE, markPageLoaded } from '@/entrypoints/espn.content';

// Lets React's act() run without warnings outside a React test framework.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  document.documentElement.removeAttribute(LOADED_ATTRIBUTE);
});

describe('extension shell', () => {
  it('popup shows the name and a loaded check', () => {
    // WXT's fake browser doesn't implement getManifest, so stub it.
    vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({
      manifest_version: 3,
      name: 'StopSpoiling',
      version: '0.0.0',
    });
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);

    act(() => root.render(<App />));

    expect(container.querySelector('h1')?.textContent).toBe('StopSpoiling');
    expect(container.querySelector('footer [role="status"]')?.textContent).toContain('Extension loaded (v0.0.0)');

    act(() => root.unmount());
  });

  it('content script marks the page as loaded', () => {
    markPageLoaded();
    expect(document.documentElement.getAttribute(LOADED_ATTRIBUTE)).toBe('loaded');
  });
});
