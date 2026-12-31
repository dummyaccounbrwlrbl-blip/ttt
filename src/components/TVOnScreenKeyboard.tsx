import React, { useState, useRef, useEffect } from 'react';
import {
  Keyboard,
  Send,
  Delete,
  CornerDownLeft,
  ArrowBigUp,
  X,
  Plus,
  Sparkles,
} from 'lucide-react';

interface TVOnScreenKeyboardProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  placeholder?: string;
  submitLabel?: string;
  contextLabel?: string;
  disabled?: boolean;
  autoFocusInput?: boolean;
}

const ALPHA_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '?'],
];

const SYMBOL_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['@', '#', '$', '%', '&', '*', '-', '+', '=', '/'],
  ['!', '?', ':', ';', "'", '"', '(', ')', '…', '—'],
];

const QUICK_PHRASES_STORAGE_KEY = 'decktv_quick_phrases_v1';
const DEFAULT_PHRASES = [
  'Great video!',
  'Thanks for sharing this.',
  'Watching this from my TV!',
  'Instant subscribe.',
  'This part was awesome:',
];

export const TVOnScreenKeyboard: React.FC<TVOnScreenKeyboardProps> = ({
  value,
  onChange,
  onSubmit,
  onCancel,
  placeholder = 'Type your comment using your TV keyboard or remote...',
  submitLabel = 'Post Comment',
  contextLabel,
  disabled = false,
  autoFocusInput = false,
}) => {
  const [mode, setMode] = useState<'onscreen' | 'system'>('onscreen');
  const [shift, setShift] = useState(false);
  const [symbols, setSymbols] = useState(false);
  const [showAddPhrase, setShowAddPhrase] = useState(false);
  const [newPhrase, setNewPhrase] = useState('');
  const [quickPhrases, setQuickPhrases] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(QUICK_PHRASES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_PHRASES;
  });

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        QUICK_PHRASES_STORAGE_KEY,
        JSON.stringify(quickPhrases)
      );
    } catch {
      // Ignore storage errors
    }
  }, [quickPhrases]);

  useEffect(() => {
    if (autoFocusInput && mode === 'system') {
      textareaRef.current?.focus();
    }
  }, [autoFocusInput, mode]);

  const insertText = (text: string) => {
    const out = shift ? text.toUpperCase() : text;
    onChange(value + out);
    if (shift) setShift(false);
  };

  const handleBackspace = () => {
    onChange(value.slice(0, -1));
  };

  const handleSavePhrase = () => {
    const cleaned = newPhrase.trim();
    if (!cleaned) return;
    if (!quickPhrases.includes(cleaned)) {
      setQuickPhrases((prev) => [cleaned, ...prev].slice(0, 10));
    }
    setNewPhrase('');
    setShowAddPhrase(false);
  };

  const handleRemovePhrase = (phrase: string) => {
    setQuickPhrases((prev) => prev.filter((p) => p !== phrase));
  };

  const rows = symbols ? SYMBOL_ROWS : ALPHA_ROWS;

  return (
    <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-4 sm:p-5 space-y-4">
      {/* Header row with context + input mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Keyboard className="w-4 h-4 text-[#A1A1AA] shrink-0" />
          <span className="text-sm font-medium text-[#F4F4F5] truncate">
            {contextLabel || 'Write a comment'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center p-1 rounded-lg bg-[#09090B] border border-white/[0.08]">
            <button
              type="button"
              data-tv-focusable
              onClick={() => setMode('onscreen')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'onscreen'
                  ? 'bg-[#222227] text-white'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              On-Screen Keyboard
            </button>
            <button
              type="button"
              data-tv-focusable
              onClick={() => {
                setMode('system');
                setTimeout(() => textareaRef.current?.focus(), 40);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'system'
                  ? 'bg-[#222227] text-white'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              TV / System IME
            </button>
          </div>

          {onCancel && (
            <button
              type="button"
              data-tv-focusable
              onClick={onCancel}
              aria-label="Cancel"
              className="p-2 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-[#18181C] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Live comment textarea (works with physical TV keyboard, phone remote, voice dictation, and on-screen keys) */}
      <div className="space-y-2">
        <textarea
          ref={textareaRef}
          data-tv-focusable
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && value.trim()) {
              e.preventDefault();
              onSubmit();
            }
          }}
          rows={3}
          disabled={disabled}
          placeholder={placeholder}
          enterKeyHint="send"
          autoCapitalize="sentences"
          className="w-full rounded-xl bg-[#09090B] border border-white/[0.12] px-4 py-3 text-base text-white placeholder-[#71717A] resize-y focus:border-white/40 leading-relaxed"
        />
        <div className="flex items-center justify-between gap-4 text-xs text-[#71717A]">
          <span className="tabular-nums">{value.length} characters</span>
          <span>
            {mode === 'system'
              ? 'Use your TV Gboard, Bluetooth keyboard, or press Ctrl+Enter to submit.'
              : 'Use arrow keys + Enter to type from your remote, or type directly above.'}
          </span>
        </div>
      </div>

      {/* Quick Phrases bar for fast couch replies */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <Sparkles className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
          {quickPhrases.map((phrase) => (
            <div
              key={phrase}
              className="group flex items-center shrink-0 rounded-lg bg-[#18181C] hover:bg-[#222227] border border-white/[0.06] transition-colors"
            >
              <button
                type="button"
                data-tv-focusable
                onClick={() =>
                  onChange(value ? `${value.trimEnd()} ${phrase}` : phrase)
                }
                className="px-3 py-1.5 text-xs font-medium text-[#E4E4E7] whitespace-nowrap cursor-pointer"
              >
                {phrase}
              </button>
              <button
                type="button"
                onClick={() => handleRemovePhrase(phrase)}
                aria-label={`Remove phrase ${phrase}`}
                className="pr-2 pl-0.5 py-1.5 text-[#71717A] hover:text-white cursor-pointer opacity-60 group-hover:opacity-100"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
          <button
            type="button"
            data-tv-focusable
            onClick={() => setShowAddPhrase((s) => !s)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-white bg-[#09090B] border border-white/[0.08] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            Save Phrase
          </button>
        </div>

        {showAddPhrase && (
          <div className="flex items-center gap-2">
            <input
              type="text"
              data-tv-focusable
              value={newPhrase}
              onChange={(e) => setNewPhrase(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSavePhrase();
              }}
              placeholder="New quick reply phrase..."
              className="flex-1 rounded-lg bg-[#09090B] border border-white/[0.12] px-3 py-2 text-sm text-white placeholder-[#71717A]"
            />
            <button
              type="button"
              data-tv-focusable
              onClick={handleSavePhrase}
              className="px-3.5 py-2 rounded-lg bg-[#222227] hover:bg-[#2E2E35] text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              Add
            </button>
          </div>
        )}
      </div>

      {/* 10-foot On-Screen TV Keyboard */}
      {mode === 'onscreen' && (
        <div className="space-y-2 pt-1 select-none" aria-label="On-screen TV keyboard">
          {rows.map((row, rowIndex) => (
            <div
              key={rowIndex}
              className="grid gap-1.5 sm:gap-2"
              style={{
                gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))`,
              }}
            >
              {row.map((key) => {
                const display = !symbols && shift ? key.toUpperCase() : key;
                return (
                  <button
                    key={key}
                    type="button"
                    data-tv-focusable
                    disabled={disabled}
                    onClick={() => insertText(key)}
                    className="h-11 sm:h-12 rounded-lg bg-[#18181C] hover:bg-[#27272E] active:scale-95 border border-white/[0.08] font-display text-base sm:text-lg font-medium text-[#F4F4F5] transition-transform cursor-pointer"
                  >
                    {display}
                  </button>
                );
              })}
            </div>
          ))}

          {/* Bottom TV Action Row */}
          <div className="grid grid-cols-12 gap-1.5 sm:gap-2 pt-0.5">
            <button
              type="button"
              data-tv-focusable
              disabled={disabled}
              onClick={() => setShift((s) => !s)}
              aria-label="Toggle uppercase"
              className={`col-span-2 h-11 sm:h-12 rounded-lg border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                shift && !symbols
                  ? 'bg-[#F4F4F5] text-[#09090B] border-white'
                  : 'bg-[#18181C] hover:bg-[#27272E] text-[#F4F4F5] border-white/[0.08]'
              }`}
            >
              <ArrowBigUp className="w-4 h-4" />
              <span className="hidden sm:inline">Shift</span>
            </button>

            <button
              type="button"
              data-tv-focusable
              disabled={disabled}
              onClick={() => setSymbols((s) => !s)}
              className="col-span-2 h-11 sm:h-12 rounded-lg bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] text-xs sm:text-sm font-semibold text-[#F4F4F5] cursor-pointer"
            >
              {symbols ? 'ABC' : '?123'}
            </button>

            <button
              type="button"
              data-tv-focusable
              disabled={disabled}
              onClick={() => onChange(value + ' ')}
              className="col-span-4 h-11 sm:h-12 rounded-lg bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] text-xs sm:text-sm font-medium text-[#D4D4D8] cursor-pointer"
            >
              Space
            </button>

            <button
              type="button"
              data-tv-focusable
              disabled={disabled || !value}
              onClick={handleBackspace}
              aria-label="Backspace"
              className="col-span-2 h-11 sm:h-12 rounded-lg bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] text-[#F4F4F5] flex items-center justify-center cursor-pointer disabled:opacity-40"
            >
              <Delete className="w-4 h-4" />
            </button>

            <button
              type="button"
              data-tv-focusable
              disabled={disabled}
              onClick={() => onChange(value + '\n')}
              aria-label="New line"
              className="col-span-2 h-11 sm:h-12 rounded-lg bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] text-[#F4F4F5] flex items-center justify-center cursor-pointer"
            >
              <CornerDownLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Submit bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          data-tv-focusable
          disabled={!value || disabled}
          onClick={() => onChange('')}
          className="px-3.5 py-2.5 rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-white hover:bg-[#18181C] transition-colors cursor-pointer disabled:opacity-40"
        >
          Clear Text
        </button>

        <div className="flex items-center gap-3">
          {onCancel && (
            <button
              type="button"
              data-tv-focusable
              onClick={onCancel}
              className="px-4 py-2.5 rounded-lg text-sm font-medium text-[#E4E4E7] bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            data-tv-focusable
            disabled={disabled || !value.trim()}
            onClick={onSubmit}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#E11D2E] hover:bg-[#F43F5E] text-sm font-semibold text-white transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            {submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
