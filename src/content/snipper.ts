import browser from 'webextension-polyfill';
import type { ExtensionMessage, SnipRect } from '../types';

(() => {
  const HOST_ID = 'assignable-snipper-host';

  // Remove any stale overlay if user triggers snipping twice
  const existing = document.getElementById(HOST_ID);
  if (existing) {
    existing.remove();
  }

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText =
    'position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 2147483647; pointer-events: auto;';

  const shadow = host.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent = `
    *, *::before, *::after {
      box-sizing: border-box;
    }

    .overlay {
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100vh;
      cursor: crosshair;
      user-select: none;
      -webkit-user-select: none;
      overflow: hidden;
      background: rgba(15, 18, 25, 0.45);
      transition: background 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .overlay.dragging {
      background: transparent;
    }

    .selection-box {
      position: fixed;
      display: none;
      border: 2px solid #4f77ff;
      border-radius: 6px;
      box-shadow: 0 0 0 99999px rgba(15, 18, 25, 0.54), 0 0 0 1px rgba(241, 244, 249, 0.25) inset;
      pointer-events: none;
    }

    .selection-box.active {
      display: block;
    }

    .dimensions {
      position: absolute;
      right: 0;
      bottom: -28px;
      padding: 2px 8px;
      border-radius: 4px;
      background: #1a1f2b;
      border: 1px solid rgba(241, 244, 249, 0.14);
      color: #f1f4f9;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 11px;
      font-weight: 500;
      line-height: 16px;
      white-space: nowrap;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.28);
    }

    .banner {
      position: fixed;
      top: 16px;
      left: 50%;
      transform: translateX(-50%);
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 8px 14px;
      border-radius: 10px;
      background: #1a1f2b;
      color: #f1f4f9;
      border: 1px solid rgba(241, 244, 249, 0.14);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.32);
      font-family: 'IBM Plex Sans', 'SF Pro Text', 'Segoe UI', system-ui, -apple-system, sans-serif;
      font-size: 12px;
      font-weight: 500;
      pointer-events: none;
    }

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 9999px;
      background: #4f77ff;
    }

    .kbd {
      padding: 1px 6px;
      border-radius: 4px;
      background: #222836;
      border: 1px solid rgba(241, 244, 249, 0.14);
      color: #a5b0c2;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11px;
      font-weight: 500;
    }
  `;

  const overlay = document.createElement('div');
  overlay.className = 'overlay';

  const selectionBox = document.createElement('div');
  selectionBox.className = 'selection-box';

  const dimensions = document.createElement('div');
  dimensions.className = 'dimensions';
  selectionBox.appendChild(dimensions);

  const banner = document.createElement('div');
  banner.className = 'banner';
  banner.innerHTML =
    '<span class="dot"></span><span>Drag to capture assignment prompt</span><span class="kbd">Esc</span>';

  overlay.appendChild(selectionBox);
  overlay.appendChild(banner);
  shadow.appendChild(style);
  shadow.appendChild(overlay);
  document.documentElement.appendChild(host);

  let isDragging = false;
  let startX = 0;
  let startY = 0;
  let currentRect: Omit<SnipRect, 'devicePixelRatio'> = {
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  };

  function cleanup(): void {
    window.removeEventListener('keydown', onKeyDown, true);
    overlay.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mousemove', onMouseMove, true);
    window.removeEventListener('mouseup', onMouseUp, true);
    overlay.removeEventListener('contextmenu', onContextMenu);
    host.remove();
  }

  function sendMessage(msg: ExtensionMessage): void {
    try {
      void browser.runtime.sendMessage(msg).catch(() => {
        // Ignore if background disconnected
      });
    } catch {
      // Ignore if background disconnected
    }
  }

  function updateBox(clientX: number, clientY: number): void {
    const clampedX = Math.max(0, Math.min(window.innerWidth, clientX));
    const clampedY = Math.max(0, Math.min(window.innerHeight, clientY));

    const x = Math.min(startX, clampedX);
    const y = Math.min(startY, clampedY);
    const width = Math.abs(clampedX - startX);
    const height = Math.abs(clampedY - startY);

    currentRect = { x, y, width, height };

    selectionBox.style.left = `${x}px`;
    selectionBox.style.top = `${y}px`;
    selectionBox.style.width = `${width}px`;
    selectionBox.style.height = `${height}px`;
    dimensions.textContent = `${Math.round(width)} × ${Math.round(height)}`;
  }

  function onMouseDown(e: MouseEvent): void {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    overlay.classList.add('dragging');
    selectionBox.classList.add('active');
    banner.style.opacity = '0.25';
    updateBox(e.clientX, e.clientY);
  }

  function onMouseMove(e: MouseEvent): void {
    if (!isDragging) return;
    e.preventDefault();
    updateBox(e.clientX, e.clientY);
  }

  function onMouseUp(e: MouseEvent): void {
    if (!isDragging) return;
    e.preventDefault();
    e.stopPropagation();

    isDragging = false;
    updateBox(e.clientX, e.clientY);

    const { x, y, width, height } = currentRect;
    cleanup();

    if (width < 12 || height < 12) {
      sendMessage({ type: 'SNIP_CANCELLED' });
      return;
    }

    // Wait two animation frames so the overlay is completely removed from compositor before captureVisibleTab
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setTimeout(() => {
          sendMessage({
            type: 'SNIP_COMPLETE',
            rect: {
              x,
              y,
              width,
              height,
              devicePixelRatio: window.devicePixelRatio || 1,
            },
          });
        }, 30);
      });
    });
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cleanup();
      sendMessage({ type: 'SNIP_CANCELLED' });
    }
  }

  function onContextMenu(e: MouseEvent): void {
    e.preventDefault();
    cleanup();
    sendMessage({ type: 'SNIP_CANCELLED' });
  }

  overlay.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove, true);
  window.addEventListener('mouseup', onMouseUp, true);
  window.addEventListener('keydown', onKeyDown, true);
  overlay.addEventListener('contextmenu', onContextMenu);
})();
