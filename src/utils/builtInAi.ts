export type BuiltInAiAvailability =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable';

export interface BuiltInAiCapability {
  supported: boolean;
  availability: BuiltInAiAvailability;
  supportsImages: boolean;
}

interface LanguageModelExpectedInput {
  type: 'text' | 'image' | 'audio';
  languages?: string[];
}

interface LanguageModelExpectedOutput {
  type: 'text';
  languages: string[];
}

const DEFAULT_OUTPUT_LANGUAGE: LanguageModelExpectedOutput[] = [
  { type: 'text', languages: ['en'] },
];

const TEXT_ONLY_INPUTS: LanguageModelExpectedInput[] = [
  { type: 'text', languages: ['en'] },
];

const MULTIMODAL_INPUTS: LanguageModelExpectedInput[] = [
  { type: 'text', languages: ['en'] },
  { type: 'image' },
];

interface LanguageModelDownloadEvent extends Event {
  loaded?: number;
}

interface LanguageModelMonitor {
  addEventListener(
    type: 'downloadprogress',
    listener: (event: LanguageModelDownloadEvent) => void,
  ): void;
}

interface LanguageModelSession {
  prompt(
    input:
      | string
      | Array<{
          role: 'user' | 'system' | 'assistant';
          content: Array<
            | { type: 'text'; value: string }
            | { type: 'image'; value: Blob }
          >;
        }>,
    options?: {
      responseConstraint?: unknown;
      signal?: AbortSignal;
    },
  ): Promise<string>;
  destroy?: () => void;
}

interface LanguageModelGlobal {
  availability(options?: {
    expectedInputs?: LanguageModelExpectedInput[];
    expectedOutputs?: LanguageModelExpectedOutput[];
  }): Promise<BuiltInAiAvailability>;
  create(options?: {
    initialPrompts?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    expectedInputs?: LanguageModelExpectedInput[];
    expectedOutputs?: LanguageModelExpectedOutput[];
    monitor?: (monitor: LanguageModelMonitor) => void;
    signal?: AbortSignal;
  }): Promise<LanguageModelSession>;
}

export class BuiltInAiError extends Error {
  readonly code:
    | 'UNAVAILABLE'
    | 'NEEDS_DOWNLOAD'
    | 'IMAGE_UNSUPPORTED'
    | 'QUOTA_EXCEEDED'
    | 'FAILED';

  constructor(
    code: BuiltInAiError['code'],
    message: string,
  ) {
    super(message);
    this.name = 'BuiltInAiError';
    this.code = code;
  }
}

export function getBuiltInLanguageModelApi(): LanguageModelGlobal | null {
  const g = globalThis as typeof globalThis & {
    LanguageModel?: LanguageModelGlobal;
  };
  if (
    g.LanguageModel &&
    typeof g.LanguageModel.availability === 'function' &&
    typeof g.LanguageModel.create === 'function'
  ) {
    return g.LanguageModel;
  }
  return null;
}

export async function inspectBuiltInAiCapability(): Promise<BuiltInAiCapability> {
  const api = getBuiltInLanguageModelApi();
  if (!api) {
    return {
      supported: false,
      availability: 'unavailable',
      supportsImages: false,
    };
  }

  try {
    const multimodalStatus = await api.availability({
      expectedInputs: MULTIMODAL_INPUTS,
      expectedOutputs: DEFAULT_OUTPUT_LANGUAGE,
    });
    if (multimodalStatus !== 'unavailable') {
      return {
        supported: true,
        availability: multimodalStatus,
        supportsImages: true,
      };
    }
  } catch {
    // Some browsers (e.g. text-only LanguageModel implementations) reject expectedInputs: image
  }

  try {
    const textStatus = await api.availability({
      expectedInputs: TEXT_ONLY_INPUTS,
      expectedOutputs: DEFAULT_OUTPUT_LANGUAGE,
    });
    return {
      supported: textStatus !== 'unavailable',
      availability: textStatus,
      supportsImages: false,
    };
  } catch {
    return {
      supported: false,
      availability: 'unavailable',
      supportsImages: false,
    };
  }
}

export async function downloadBuiltInAiModel(
  onProgress?: (percent: number) => void,
): Promise<BuiltInAiCapability> {
  const api = getBuiltInLanguageModelApi();
  if (!api) {
    throw new BuiltInAiError(
      'UNAVAILABLE',
      'Built-in Browser AI is not supported in this browser.',
    );
  }

  const cap = await inspectBuiltInAiCapability();
  if (cap.availability === 'unavailable') {
    throw new BuiltInAiError(
      'UNAVAILABLE',
      'This device does not meet the hardware/disk requirements for Built-in AI.',
    );
  }

  const session = await api.create({
    expectedInputs: cap.supportsImages ? MULTIMODAL_INPUTS : TEXT_ONLY_INPUTS,
    expectedOutputs: DEFAULT_OUTPUT_LANGUAGE,
    monitor(monitor) {
      monitor.addEventListener('downloadprogress', (event) => {
        const pct = Math.max(
          0,
          Math.min(100, Math.round((event.loaded ?? 0) * 100)),
        );
        onProgress?.(pct);
      });
    },
  });
  session.destroy?.();

  return inspectBuiltInAiCapability();
}

export async function promptBuiltInAi(opts: {
  systemPrompt: string;
  userText: string;
  images: string[];
  schema: unknown;
  signal?: AbortSignal;
}): Promise<string> {
  if (opts.signal?.aborted) {
    throw new DOMException('Processing was cancelled.', 'AbortError');
  }

  const api = getBuiltInLanguageModelApi();
  if (!api) {
    throw new BuiltInAiError(
      'UNAVAILABLE',
      'Built-in Browser AI is not available in this browser.',
    );
  }

  const cap = await inspectBuiltInAiCapability();
  if (cap.availability === 'unavailable') {
    throw new BuiltInAiError(
      'UNAVAILABLE',
      'Built-in Browser AI is unavailable on this browser or hardware.',
    );
  }
  if (cap.availability !== 'available') {
    throw new BuiltInAiError(
      'NEEDS_DOWNLOAD',
      'Built-in Browser AI model needs to finish downloading in Settings first.',
    );
  }

  const hasImages = opts.images.length > 0;
  if (hasImages && !cap.supportsImages) {
    throw new BuiltInAiError(
      'IMAGE_UNSUPPORTED',
      'This browser’s built-in AI only supports text prompts (no image input).',
    );
  }

  let session: LanguageModelSession | null = null;
  try {
    session = await api.create({
      initialPrompts: [{ role: 'system', content: opts.systemPrompt }],
      expectedInputs: hasImages ? MULTIMODAL_INPUTS : TEXT_ONLY_INPUTS,
      expectedOutputs: DEFAULT_OUTPUT_LANGUAGE,
      signal: opts.signal,
    });

    if (!hasImages) {
      return await session.prompt(opts.userText, {
        responseConstraint: opts.schema,
        signal: opts.signal,
      });
    }

    const imageBlobs = await Promise.all(
      opts.images.map(async (dataUrl) => {
        const res = await fetch(dataUrl);
        return await res.blob();
      }),
    );

    const content: Array<
      { type: 'text'; value: string } | { type: 'image'; value: Blob }
    > = [
      { type: 'text', value: opts.userText },
      ...imageBlobs.map((blob) => ({ type: 'image' as const, value: blob })),
    ];

    return await session.prompt([{ role: 'user', content }], {
      responseConstraint: opts.schema,
      signal: opts.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    if (
      err instanceof DOMException &&
      err.name === 'QuotaExceededError'
    ) {
      throw new BuiltInAiError(
        'QUOTA_EXCEEDED',
        'Prompt exceeded the on-device model context window. Try fewer pages or use a cloud API key.',
      );
    }
    if (err instanceof BuiltInAiError) {
      throw err;
    }
    throw new BuiltInAiError(
      'FAILED',
      err instanceof Error
        ? `Built-in AI failed: ${err.message}`
        : 'Built-in AI failed to process the request.',
    );
  } finally {
    session?.destroy?.();
  }
}
