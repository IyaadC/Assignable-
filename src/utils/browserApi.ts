import type { Browser } from 'webextension-polyfill';

type BrowserWithSidebar = Browser & {
  sidebarAction?: {
    open?: () => Promise<void>;
  };
};

let cachedBrowser: Browser | null = null;

export function isExtensionContext(): boolean {
  const g = globalThis as typeof globalThis & {
    browser?: { runtime?: { id?: string } };
  };
  return Boolean(g.browser?.runtime?.id || g.chrome?.runtime?.id);
}

export async function getBrowser(): Promise<Browser | null> {
  if (!isExtensionContext()) return null;
  if (cachedBrowser) return cachedBrowser;
  const mod = await import('webextension-polyfill');
  cachedBrowser = mod.default;
  return cachedBrowser;
}

export function getRuntimeUrl(path: string): string {
  const normalized = path.replace(/^\/+/, '');
  const g = globalThis as typeof globalThis & {
    browser?: { runtime?: { getURL?: (p: string) => string } };
  };

  if (g.browser?.runtime?.getURL) {
    return g.browser.runtime.getURL(normalized);
  }
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
    return chrome.runtime.getURL(normalized);
  }
  return `/${normalized}`;
}

async function openPanelFallbackTab(): Promise<void> {
  const panelUrl = getRuntimeUrl('sidepanel.html');
  const b = await getBrowser();
  if (b?.tabs?.create) {
    await b.tabs.create({ url: panelUrl });
    return;
  }
  if (typeof window !== 'undefined') {
    window.open(panelUrl, '_blank', 'noopener,noreferrer');
  }
}

/**
 * Opens the extension workspace panel across Chrome/Edge (sidePanel)
 * and Firefox (sidebarAction), falling back to a tab if unavailable.
 * Invokes browser panel APIs synchronously first to preserve user gestures.
 */
export function openExtensionPanel(windowId?: number): Promise<void> {
  const g = globalThis as typeof globalThis & {
    browser?: BrowserWithSidebar;
  };

  // Chrome & Microsoft Edge MV3 sidePanel API
  if (typeof chrome !== 'undefined' && chrome.sidePanel?.open) {
    const openOpts =
      windowId !== undefined
        ? ({ windowId } as chrome.sidePanel.OpenOptions)
        : ({} as chrome.sidePanel.OpenOptions);

    return chrome.sidePanel.open(openOpts).catch(() => openPanelFallbackTab());
  }

  // Firefox MV3 sidebar_action API
  if (g.browser?.sidebarAction?.open) {
    return g.browser.sidebarAction.open().catch(() => openPanelFallbackTab());
  }

  return openPanelFallbackTab();
}
