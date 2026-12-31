import { useEffect } from 'react';

type Direction = 'up' | 'down' | 'left' | 'right';

function findNextFocusable(
  current: HTMLElement,
  direction: Direction
): HTMLElement | null {
  const scopeRoot =
    current.closest('[data-tv-scope="modal"]') || document.body;
  const candidates = Array.from(
    scopeRoot.querySelectorAll<HTMLElement>('[data-tv-focusable]')
  ).filter((el) => {
    if (el === current) return false;
    if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });

  if (candidates.length === 0) return null;

  const curRect = current.getBoundingClientRect();
  const cx = curRect.left + curRect.width / 2;
  const cy = curRect.top + curRect.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    const ex = r.left + r.width / 2;
    const ey = r.top + r.height / 2;
    const dx = ex - cx;
    const dy = ey - cy;

    let primary = 0;
    let secondary = 0;

    switch (direction) {
      case 'right':
        if (dx <= 6) continue;
        primary = dx;
        secondary = Math.abs(dy);
        break;
      case 'left':
        if (dx >= -6) continue;
        primary = -dx;
        secondary = Math.abs(dy);
        break;
      case 'down':
        if (dy <= 6) continue;
        primary = dy;
        secondary = Math.abs(dx);
        break;
      case 'up':
        if (dy >= -6) continue;
        primary = -dy;
        secondary = Math.abs(dx);
        break;
    }

    // Weight perpendicular drift slightly higher so rows/columns feel crisp on TV remotes
    const score = primary + secondary * 2.1;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  return best;
}

export function useTVNavigation(options: {
  enabled?: boolean;
  onBack?: () => void;
}) {
  const { enabled = true, onBack } = options;

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTypingField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (onBack) {
          onBack();
        }
        return;
      }

      // Allow normal cursor editing inside text inputs unless user presses Escape
      if (isTypingField) return;

      let direction: Direction | null = null;
      if (e.key === 'ArrowUp') direction = 'up';
      else if (e.key === 'ArrowDown') direction = 'down';
      else if (e.key === 'ArrowLeft') direction = 'left';
      else if (e.key === 'ArrowRight') direction = 'right';

      if (!direction) return;

      const active = document.activeElement as HTMLElement | null;
      if (!active || active === document.body || !active.hasAttribute('data-tv-focusable')) {
        const scopeRoot =
          document.querySelector('[data-tv-scope="modal"]') || document.body;
        const first = scopeRoot.querySelector<HTMLElement>('[data-tv-focusable]');
        if (first) {
          e.preventDefault();
          first.focus();
          first.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        return;
      }

      const next = findNextFocusable(active, direction);
      if (next) {
        e.preventDefault();
        next.focus();
        next.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, onBack]);
}
