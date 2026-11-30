/**
 * Shared target-browser configuration and MV3 manifest generator
 * for Chrome, Microsoft Edge, and Firefox.
 */

export const VALID_TARGETS = ['chrome', 'edge', 'firefox'];

export function resolveTargetBrowser(raw = process.env.TARGET_BROWSER) {
  const normalized = (raw || 'chrome').toLowerCase().trim();
  if (!VALID_TARGETS.includes(normalized)) {
    throw new Error(
      `Unsupported TARGET_BROWSER "${raw}". Expected one of: ${VALID_TARGETS.join(', ')}`,
    );
  }
  return normalized;
}

export function getOutDir(targetBrowser) {
  return `dist-${targetBrowser}`;
}

export function createManifest(targetBrowser) {
  const icons = {
    16: 'icons/icon16.png',
    48: 'icons/icon48.png',
    128: 'icons/icon128.png',
  };

  const base = {
    manifest_version: 3,
    name: 'Assignable — AI Assignment Breakdown',
    short_name: 'Assignable',
    version: '1.0.0',
    description:
      'Capture screenshots or PDFs of assignment prompts and use AI to extract deadlines, actionable subtasks, and realistic time estimates.',
    host_permissions: ['<all_urls>'],
    action: {
      default_popup: 'popup.html',
      default_title: 'Assignable',
      default_icon: icons,
    },
    icons,
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'self';",
    },
  };

  if (targetBrowser === 'firefox') {
    return {
      ...base,
      permissions: ['activeTab', 'scripting', 'storage', 'tabs'],
      sidebar_action: {
        default_panel: 'sidepanel.html',
        default_title: 'Assignable',
        default_icon: icons,
      },
      background: {
        scripts: ['background.js'],
        type: 'module',
      },
      browser_specific_settings: {
        gecko: {
          id: 'assignable@iyaadc.github.io',
          strict_min_version: '121.0',
        },
      },
    };
  }

  // Chrome & Microsoft Edge
  return {
    ...base,
    permissions: ['activeTab', 'scripting', 'storage', 'sidePanel', 'tabs'],
    side_panel: {
      default_path: 'sidepanel.html',
    },
    background: {
      service_worker: 'background.js',
      type: 'module',
    },
  };
}
