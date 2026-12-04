import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import App from '@/entrypoints/popup/App';
import { LOADED_ATTRIBUTE, markPageLoaded } from '@/entrypoints/espn.content';

// Lets React's act() run without warnings outside a React test framework.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  fakeBrowser.reset();
  document.body.innerHTML = '';
  document.documentElement.removeAttribute(LOADED_ATTRIBUTE);
});

describe('extension shell', () => {
  it('popup shows the team picker and hides unviewed scores by default', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => root.render(<App />));

    expect(container.querySelector('h1')?.textContent).toBe('StopSpoiling');
    expect(container.querySelector('[role="switch"]')?.getAttribute('aria-checked')).toBe('true');
    expect(container.querySelector('select')).not.toBeNull();

    act(() => root.unmount());
  });

  it('content script marks the page as loaded', () => {
    markPageLoaded();
    expect(document.documentElement.getAttribute(LOADED_ATTRIBUTE)).toBe('loaded');
  });
});
