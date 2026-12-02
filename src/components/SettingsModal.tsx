import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Moon, Monitor, Sun, X, Check } from 'lucide-react';
import type { AIProvider, BufferMultiplier, ThemeMode, UserSettings } from '../types';
import { GEMINI_AVAILABLE_MODELS } from '../utils/aiClient';
import {
  MAX_BUFFER_MULTIPLIER,
  MIN_BUFFER_MULTIPLIER,
  normalizeBufferMultiplier,
} from '../utils/storage';

interface SettingsModalProps {
  isOpen: boolean;
  settings: UserSettings;
  onSave: (next: UserSettings) => Promise<void>;
  onClose: () => void;
}

const PROVIDER_MODELS: Record<AIProvider, Array<{ value: string; label: string }>> = {
  gemini: GEMINI_AVAILABLE_MODELS,
  openai: [
    { value: 'gpt-4o-mini', label: 'GPT-4o Mini (Fast & Cost-Effective)' },
    { value: 'gpt-4o', label: 'GPT-4o (High Accuracy)' },
  ],
};

const BUFFER_OPTIONS: Array<{ value: BufferMultiplier; label: string; hint: string }> = [
  { value: 1.0, label: '1.0x', hint: 'Exact pace' },
  { value: 1.25, label: '1.25x', hint: '+25% buffer' },
  { value: 1.5, label: '1.5x', hint: '+50% buffer' },
];

const PRESET_BUFFER_VALUES = new Set(BUFFER_OPTIONS.map((o) => o.value));

function formatBufferDelta(multiplier: number): string {
  const pct = Math.round((multiplier - 1) * 100);
  if (pct === 0) return 'Exact pace';
  if (pct > 0) return `+${pct}% buffer`;
  return `${pct}% faster`;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<UserSettings>(settings);
  const [customBufferOpen, setCustomBufferOpen] = useState(
    () => !PRESET_BUFFER_VALUES.has(settings.bufferMultiplier),
  );
  const [customBufferInput, setCustomBufferInput] = useState(
    () => String(settings.bufferMultiplier),
  );
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft(settings);
      setCustomBufferOpen(!PRESET_BUFFER_VALUES.has(settings.bufferMultiplier));
      setCustomBufferInput(String(settings.bufferMultiplier));
    }
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const activeKey = draft.apiKeys[draft.provider];
  const activeModel = draft.models[draft.provider];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const normalizedMultiplier = normalizeBufferMultiplier(
        customBufferOpen ? customBufferInput : draft.bufferMultiplier,
        draft.bufferMultiplier,
      );
      await onSave({
        ...draft,
        bufferMultiplier: normalizedMultiplier,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="settings-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              AI provider, study buffer & appearance
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* AI Provider */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              AI Provider
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['gemini', 'openai'] as AIProvider[]).map((provider) => {
                const selected = draft.provider === provider;
                return (
                  <button
                    key={provider}
                    type="button"
                    onClick={() => setDraft({ ...draft, provider })}
                    className={`px-3 py-2.5 rounded-xl border text-left transition-all ${
                      selected
                        ? 'border-brand-600 dark:border-brand-400 bg-brand-50 dark:bg-brand-900/35 text-brand-800 dark:text-brand-300 ring-1 ring-brand-500/35'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="text-sm font-semibold">
                      {provider === 'gemini' ? 'Google Gemini' : 'OpenAI'}
                    </div>
                    <div className="text-[11px] opacity-75">
                      {provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o / 4o-mini'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Model Selector */}
          <div className="space-y-1.5">
            <label
              htmlFor="model-select"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Model
            </label>
            <select
              id="model-select"
              value={activeModel}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  models: { ...draft.models, [draft.provider]: e.target.value },
                })
              }
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {PROVIDER_MODELS[draft.provider].map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            {draft.provider === 'gemini' && (
              <label className="mt-2 flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.geminiAutoFallback}
                  onChange={(e) =>
                    setDraft({ ...draft, geminiAutoFallback: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-700 accent-brand-500"
                />
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Auto-fallback to newer models if unavailable (404/503)
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    Tries <code className="font-mono">gemini-2.5-flash</code> first, then steps up to{' '}
                    <code className="font-mono">gemini-3.5-flash-lite</code> and{' '}
                    <code className="font-mono">gemini-3.8-flash</code> if unavailable or overloaded.
                  </p>
                </div>
              </label>
            )}
          </div>

          {/* API Key */}
          <div className="space-y-1.5">
            <label
              htmlFor="api-key-input"
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {draft.provider === 'gemini' ? 'Gemini API Key' : 'OpenAI API Key'}
            </label>
            <div className="relative">
              <input
                id="api-key-input"
                type={showKey ? 'text' : 'password'}
                value={activeKey}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    apiKeys: { ...draft.apiKeys, [draft.provider]: e.target.value },
                  })
                }
                placeholder={
                  draft.provider === 'gemini' ? 'AIzaSy...' : 'sk-proj-...'
                }
                autoComplete="off"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-3 pr-10 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Stored locally on your device via extension local storage.
            </p>
          </div>

          {/* Study Buffer Multiplier */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Study Session Buffer Multiplier
              </label>
              <span className="text-[11px] font-semibold text-brand-700 dark:text-brand-400">
                {draft.bufferMultiplier}x ({formatBufferDelta(draft.bufferMultiplier)})
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {BUFFER_OPTIONS.map((opt) => {
                const selected = !customBufferOpen && draft.bufferMultiplier === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setCustomBufferOpen(false);
                      setCustomBufferInput(String(opt.value));
                      setDraft({ ...draft, bufferMultiplier: opt.value });
                    }}
                    className={`p-2 rounded-xl border text-center transition-all ${
                      selected
                        ? 'border-brand-600 dark:border-brand-400 bg-brand-50 dark:bg-brand-900/35 text-brand-800 dark:text-brand-300'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="text-sm font-bold">{opt.label}</div>
                    <div className="text-[10px] opacity-75 leading-tight mt-0.5">
                      {opt.hint}
                    </div>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setCustomBufferOpen(true);
                  setCustomBufferInput(String(draft.bufferMultiplier));
                }}
                className={`p-2 rounded-xl border text-center transition-all ${
                  customBufferOpen || !PRESET_BUFFER_VALUES.has(draft.bufferMultiplier)
                    ? 'border-brand-600 dark:border-brand-400 bg-brand-50 dark:bg-brand-900/35 text-brand-800 dark:text-brand-300'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="text-sm font-bold">Custom</div>
                <div className="text-[10px] opacity-75 leading-tight mt-0.5">
                  0.25x–4.0x
                </div>
              </button>
            </div>

            {customBufferOpen && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="custom-buffer-input"
                    className="text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Custom multiplier ({MIN_BUFFER_MULTIPLIER}x – {MAX_BUFFER_MULTIPLIER}x)
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      id="custom-buffer-input"
                      type="number"
                      min={MIN_BUFFER_MULTIPLIER}
                      max={MAX_BUFFER_MULTIPLIER}
                      step="0.05"
                      value={customBufferInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setCustomBufferInput(raw);
                        const parsed = Number(raw);
                        if (
                          Number.isFinite(parsed) &&
                          parsed >= MIN_BUFFER_MULTIPLIER &&
                          parsed <= MAX_BUFFER_MULTIPLIER
                        ) {
                          setDraft({
                            ...draft,
                            bufferMultiplier: Math.round(parsed * 100) / 100,
                          });
                        }
                      }}
                      onBlur={() => {
                        const normalized = normalizeBufferMultiplier(
                          customBufferInput,
                          draft.bufferMultiplier,
                        );
                        setCustomBufferInput(String(normalized));
                        setDraft({ ...draft, bufferMultiplier: normalized });
                      }}
                      className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-right text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                    <span className="text-xs font-semibold text-slate-500">x</span>
                  </div>
                </div>

                <input
                  type="range"
                  aria-label="Custom buffer slider"
                  min={MIN_BUFFER_MULTIPLIER}
                  max={MAX_BUFFER_MULTIPLIER}
                  step="0.05"
                  value={draft.bufferMultiplier}
                  onChange={(e) => {
                    const next = normalizeBufferMultiplier(Number(e.target.value));
                    setCustomBufferInput(String(next));
                    setDraft({ ...draft, bufferMultiplier: next });
                  }}
                  className="w-full accent-brand-500 cursor-pointer"
                />

                <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                  <span>0.25x (Faster)</span>
                  <span>1.0x (Exact)</span>
                  <span>4.0x (Max buffer)</span>
                </div>
              </div>
            )}
          </div>

          {/* Focus & Timer Preferences */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Focus &amp; Timer Preferences
            </label>
            <div className="space-y-2">
              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.defaultFocusMode}
                  onChange={(e) =>
                    setDraft({ ...draft, defaultFocusMode: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-700 accent-brand-500"
                />
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Default to Single-Task Focus Mode
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    Open assignments spotlighting one step at a time to reduce overwhelm.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.timerSoundEnabled}
                  onChange={(e) =>
                    setDraft({ ...draft, timerSoundEnabled: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-700 accent-brand-500"
                />
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Play gentle chime when subtask timer finishes
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    Soft audio cue alongside the completion banner.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Theme */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Theme
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: 'system', label: 'System', Icon: Monitor },
                  { value: 'light', label: 'Light', Icon: Sun },
                  { value: 'dark', label: 'Dark', Icon: Moon },
                ] as Array<{ value: ThemeMode; label: string; Icon: React.FC<{ className?: string }> }>
              ).map(({ value, label, Icon }) => {
                const selected = draft.theme === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setDraft({ ...draft, theme: value })}
                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border text-xs font-medium transition-all ${
                      selected
                        ? 'border-brand-600 dark:border-brand-400 bg-brand-50 dark:bg-brand-900/35 text-brand-800 dark:text-brand-300'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-brand-400 hover:bg-brand-500 text-slate-950 shadow-sm disabled:opacity-60 transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
