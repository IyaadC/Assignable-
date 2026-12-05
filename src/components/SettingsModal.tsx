import React, { useEffect, useState } from 'react';
import {
  Check,
  Cpu,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Monitor,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import type { AIProvider, BufferMultiplier, ThemeMode, UserSettings } from '../types';
import {
  BUILTIN_AVAILABLE_MODELS,
  GEMINI_AVAILABLE_MODELS,
  MISTRAL_AVAILABLE_MODELS,
  OPENAI_AVAILABLE_MODELS,
  OPENROUTER_AVAILABLE_MODELS,
} from '../utils/aiClient';
import {
  downloadBuiltInAiModel,
  inspectBuiltInAiCapability,
  type BuiltInAiCapability,
} from '../utils/builtInAi';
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
  onBuiltInStatusChange?: (cap: BuiltInAiCapability) => void;
}

const PROVIDER_MODELS: Record<AIProvider, Array<{ value: string; label: string }>> = {
  gemini: GEMINI_AVAILABLE_MODELS,
  openrouter: OPENROUTER_AVAILABLE_MODELS,
  mistral: MISTRAL_AVAILABLE_MODELS,
  openai: OPENAI_AVAILABLE_MODELS,
  builtin: BUILTIN_AVAILABLE_MODELS,
};

const PROVIDER_META: Array<{
  id: AIProvider;
  title: string;
  subtitle: string;
  keyLabel: string;
  keyPlaceholder: string;
  keyHelp: string;
}> = [
  {
    id: 'gemini',
    title: 'Google Gemini',
    subtitle: 'Free tier · Google acct',
    keyLabel: 'Gemini API Key',
    keyPlaceholder: 'AIzaSy...',
    keyHelp: 'Get a free key at aistudio.google.com/apikey (no card required).',
  },
  {
    id: 'openrouter',
    title: 'OpenRouter',
    subtitle: 'Free vision · No SMS',
    keyLabel: 'OpenRouter API Key',
    keyPlaceholder: 'sk-or-v1-...',
    keyHelp: 'Get a free key at openrouter.ai/keys (50 free req/day; 1,000/day with $10 credits).',
  },
  {
    id: 'mistral',
    title: 'Mistral AI',
    subtitle: 'Free mode · SMS verify',
    keyLabel: 'Mistral API Key',
    keyPlaceholder: '...',
    keyHelp: 'Free mode at console.mistral.ai (requires mobile SMS verification).',
  },
  {
    id: 'openai',
    title: 'OpenAI',
    subtitle: 'Paid billing',
    keyLabel: 'OpenAI API Key',
    keyPlaceholder: 'sk-proj-...',
    keyHelp: 'Paid pay-as-you-go key from platform.openai.com/api-keys.',
  },
  {
    id: 'builtin',
    title: 'Built-in AI Only',
    subtitle: 'On-device · No key',
    keyLabel: '',
    keyPlaceholder: '',
    keyHelp: '',
  },
];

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
  onBuiltInStatusChange,
}) => {
  const [draft, setDraft] = useState<UserSettings>(settings);
  const [customBufferOpen, setCustomBufferOpen] = useState(
    () => !PRESET_BUFFER_VALUES.has(settings.bufferMultiplier),
  );
  const [customBufferInput, setCustomBufferInput] = useState(
    () => String(settings.bufferMultiplier),
  );
  const [builtInCap, setBuiltInCap] = useState<BuiltInAiCapability | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(settings);
    setCustomBufferOpen(!PRESET_BUFFER_VALUES.has(settings.bufferMultiplier));
    setCustomBufferInput(String(settings.bufferMultiplier));
    setDownloadError(null);
    void inspectBuiltInAiCapability().then((cap) => {
      setBuiltInCap(cap);
      onBuiltInStatusChange?.(cap);
    });
  }, [isOpen, onBuiltInStatusChange, settings]);

  if (!isOpen) return null;

  const activeProviderMeta =
    PROVIDER_META.find((p) => p.id === draft.provider) ?? PROVIDER_META[0];
  const activeKey = draft.apiKeys[draft.provider] ?? '';
  const activeModel = draft.models[draft.provider] ?? '';

  const handleDownloadBuiltIn = async () => {
    setDownloadError(null);
    setDownloadProgress(0);
    try {
      const nextCap = await downloadBuiltInAiModel((pct) =>
        setDownloadProgress(pct),
      );
      setBuiltInCap(nextCap);
      onBuiltInStatusChange?.(nextCap);
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : 'Could not download Built-in AI model.',
      );
    } finally {
      setDownloadProgress(null);
    }
  };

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-hairline)]">
          <div>
            <h2
              id="settings-title"
              className="text-base font-medium text-[var(--text-primary)]"
            >
              Settings
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              AI provider, study buffer &amp; appearance
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors duration-150 ease-craft"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Built-in On-Device AI (Zero API Key) */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.5} />
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  Built-in browser AI (no API key)
                </span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md border text-xs font-medium capitalize ${
                  builtInCap?.availability === 'available'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-ink)]'
                    : builtInCap?.availability === 'downloadable' ||
                        builtInCap?.availability === 'downloading'
                      ? 'border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-muted)]'
                }`}
              >
                {builtInCap?.availability ?? 'checking'}
              </span>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.preferBuiltInAi}
                onChange={(e) =>
                  setDraft({ ...draft, preferBuiltInAi: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
              />
              <span className="text-xs text-[var(--text-secondary)] leading-snug">
                Automatically use on-device AI first when available, and fall back to your cloud key if unsupported or prompt exceeds local limits.
              </span>
            </label>

            {builtInCap?.availability === 'downloadable' && (
              <button
                type="button"
                disabled={downloadProgress !== null}
                onClick={() => void handleDownloadBuiltIn()}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-[var(--accent-fg)] text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft"
              >
                <Download className="w-4 h-4" strokeWidth={1.5} />
                {downloadProgress !== null
                  ? `Downloading (${downloadProgress}%)`
                  : 'Download on-device model'}
              </button>
            )}

            {builtInCap?.availability === 'unavailable' && (
              <p className="text-xs text-[var(--text-muted)] leading-snug">
                Requires Chrome 138+ desktop with ≥ 22 GB free disk and 16+ GB RAM (or &gt;4 GB VRAM). Unsupported on Firefox, default Edge Stable, and 8 GB laptops — use a free Gemini or OpenRouter key below.
              </p>
            )}

            {downloadError && (
              <p className="text-xs text-[var(--negative)] font-medium">
                {downloadError}
              </p>
            )}
          </div>

          {/* AI Provider */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              {draft.provider === 'builtin'
                ? 'AI provider'
                : 'Cloud / fallback AI provider'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {PROVIDER_META.map((meta) => {
                const selected = draft.provider === meta.id;
                return (
                  <button
                    key={meta.id}
                    type="button"
                    onClick={() => setDraft({ ...draft, provider: meta.id })}
                    className={`px-3 py-2 rounded-lg border text-left transition-colors duration-150 ease-craft ${
                      selected
                        ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--text-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <div className="text-xs font-medium text-[var(--text-primary)]">{meta.title}</div>
                    <div className="text-xs text-[var(--text-muted)]">{meta.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Model Selector */}
          <div className="space-y-2">
            <label
              htmlFor="model-select"
              className="block text-xs font-medium text-[var(--text-secondary)]"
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
              className="w-full h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              {PROVIDER_MODELS[draft.provider].map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            {draft.provider === 'gemini' && (
              <div className="pt-1 space-y-2">
                <label className="flex items-start gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.geminiAutoFallback}
                    onChange={(e) =>
                      setDraft({ ...draft, geminiAutoFallback: e.target.checked })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
                  />
                  <div className="space-y-0.5">
                    <div className="text-xs font-medium text-[var(--text-primary)]">
                      Auto-fallback to newer models if unavailable (404/503)
                    </div>
                    <p className="text-xs text-[var(--text-muted)] leading-snug">
                      Tries <code className="font-mono">gemini-2.5-flash</code> first, then steps up to{' '}
                      <code className="font-mono">gemini-3.5-flash-lite</code> and{' '}
                      <code className="font-mono">gemini-3.8-flash</code>.
                    </p>
                  </div>
                </label>

                {draft.geminiAutoFallback && (
                  <label className="flex items-start gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.geminiFallbackOnRateLimit}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          geminiFallbackOnRateLimit: e.target.checked,
                        })
                      }
                      className="mt-0.5 h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
                    />
                    <div className="space-y-0.5">
                      <div className="text-xs font-medium text-[var(--text-primary)]">
                        Also fall back across models on rate limit (429)
                      </div>
                      <p className="text-xs text-[var(--text-muted)] leading-snug">
                        Stretches free-tier daily limits by rotating to the next Gemini model bucket on HTTP 429.
                      </p>
                    </div>
                  </label>
                )}
              </div>
            )}
          </div>

          {/* API Key (only for cloud providers) */}
          {draft.provider !== 'builtin' && (
            <div className="space-y-1.5">
              <label
                htmlFor="api-key-input"
                className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]"
              >
                <KeyRound className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                {activeProviderMeta.keyLabel}
              </label>
              <div className="relative">
                <input
                  id="api-key-input"
                  type={showKey ? 'text' : 'password'}
                  value={activeKey}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      apiKeys: {
                        ...draft.apiKeys,
                        [draft.provider]: e.target.value,
                      },
                    })
                  }
                  placeholder={activeProviderMeta.keyPlaceholder}
                  autoComplete="off"
                  className="w-full h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] pl-3 pr-10 text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                >
                  {showKey ? (
                    <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                  ) : (
                    <Eye className="w-4 h-4" strokeWidth={1.5} />
                  )}
                </button>
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-snug">
                {activeProviderMeta.keyHelp} Stored locally on your device.
              </p>
            </div>
          )}

          {/* Study Buffer Multiplier */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Study session buffer multiplier
              </label>
              <span className="text-xs font-mono tabular font-medium text-[var(--accent-ink)]">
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
                    className={`p-2 rounded-lg border text-center transition-colors duration-150 ease-craft ${
                      selected
                        ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--text-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <div className="text-xs font-mono tabular font-medium">{opt.label}</div>
                    <div className="text-[11px] text-[var(--text-muted)] leading-tight mt-0.5">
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
                className={`p-2 rounded-lg border text-center transition-colors duration-150 ease-craft ${
                  customBufferOpen || !PRESET_BUFFER_VALUES.has(draft.bufferMultiplier)
                    ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--text-primary)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] text-[var(--text-secondary)]'
                }`}
              >
                <div className="text-xs font-medium">Custom</div>
                <div className="text-[11px] font-mono tabular text-[var(--text-muted)] leading-tight mt-0.5">
                  0.25x–4.0x
                </div>
              </button>
            </div>

            {customBufferOpen && (
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="custom-buffer-input"
                    className="text-xs font-medium text-[var(--text-secondary)]"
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
                      className="w-20 h-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-right text-xs font-mono tabular font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    />
                    <span className="text-xs font-mono text-[var(--text-muted)]">x</span>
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
                  className="w-full accent-[var(--accent)] cursor-pointer"
                />

                <div className="flex items-center justify-between text-xs font-mono tabular text-[var(--text-muted)]">
                  <span>0.25x (Faster)</span>
                  <span>1.0x (Exact)</span>
                  <span>4.0x (Max)</span>
                </div>
              </div>
            )}
          </div>

          {/* Focus & Timer Preferences */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Focus &amp; timer preferences
            </label>
            <div className="space-y-2">
              <label className="flex items-start gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.defaultFocusMode}
                  onChange={(e) =>
                    setDraft({ ...draft, defaultFocusMode: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
                />
                <div className="space-y-0.5">
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    Default to single-task focus mode
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-snug">
                    Open assignments spotlighting one step at a time to reduce overwhelm.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.timerSoundEnabled}
                  onChange={(e) =>
                    setDraft({ ...draft, timerSoundEnabled: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
                />
                <div className="space-y-0.5">
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    Play gentle chime when subtask timer finishes
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-snug">
                    Soft audio cue alongside the completion banner.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Theme */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Theme
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: 'system', label: 'System', Icon: Monitor },
                  { value: 'light', label: 'Light', Icon: Sun },
                  { value: 'dark', label: 'Dark', Icon: Moon },
                ] as Array<{ value: ThemeMode; label: string; Icon: React.FC<{ className?: string; strokeWidth?: number }> }>
              ).map(({ value, label, Icon }) => {
                const selected = draft.theme === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setDraft({ ...draft, theme: value })}
                    className={`flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition-colors duration-150 ease-craft ${
                      selected
                        ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-ink)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.5} />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] transition-colors duration-150 ease-craft"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] shadow-soft disabled:opacity-60 active:scale-[0.98] transition-colors duration-150 ease-craft"
            >
              <Check className="w-4 h-4" strokeWidth={1.5} />
              {saving ? 'Saving' : 'Save settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
