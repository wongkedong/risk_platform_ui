import type { ApiError } from './errorMap';

export interface ErrorNoticeOptions {
  copyable?: boolean;
  duration?: number;
}

/**
 * Copy a string to clipboard with a safe fallback for insecure contexts.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy fallback
  }
  try {
    if (typeof document === 'undefined') {
      return false;
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand?.('copy') ?? false;
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Default error presenter: friendly message + traceId with a one-click copy button.
 * Rendered with a lightweight DOM toast so the network layer does not hard-depend on Element Plus styles.
 */
export function showApiError(error: ApiError, options: ErrorNoticeOptions = {}): void {
  if (typeof document === 'undefined') {
    return;
  }
  const { copyable = true, duration = 5000 } = options;
  const container = document.createElement('div');
  container.setAttribute('role', 'alert');
  container.setAttribute('data-fin-error-toast', error.code);
  container.style.cssText = [
    'position:fixed',
    'top:16px',
    'left:50%',
    'transform:translateX(-50%)',
    'z-index:9999',
    'min-width:320px',
    'max-width:640px',
    'padding:12px 16px',
    'border-radius:6px',
    'border:1px solid #f3c4c0',
    'background:#fff5f4',
    'color:#7a1f18',
    'box-shadow:0 6px 20px rgba(0,0,0,.12)',
    'font-size:13px',
    'line-height:20px',
  ].join(';');

  const messageEl = document.createElement('div');
  messageEl.textContent = `[${error.code}] ${error.message}`;
  container.appendChild(messageEl);

  if (error.traceId) {
    const traceRow = document.createElement('div');
    traceRow.style.cssText = 'margin-top:6px;display:flex;align-items:center;gap:8px;font-size:12px;';
    const traceLabel = document.createElement('span');
    traceLabel.textContent = `traceId: ${error.traceId}`;
    traceRow.appendChild(traceLabel);
    if (copyable) {
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.textContent = '复制';
      copyButton.style.cssText =
        'cursor:pointer;border:1px solid #d9a39d;border-radius:3px;background:#fff;padding:0 6px;font-size:12px;';
      copyButton.addEventListener('click', () => {
        void copyTextToClipboard(error.traceId);
      });
      traceRow.appendChild(copyButton);
    }
    container.appendChild(traceRow);
  }

  document.body.appendChild(container);
  window.setTimeout(() => {
    container.remove();
  }, duration);
}
