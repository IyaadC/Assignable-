import type {
  AIAssignmentOutput,
  Confidence,
  MicroStep,
  Priority,
  Subtask,
  UserSettings,
} from '../types';

export interface AnalyzeAssignmentInput {
  text?: string;
  images?: string[]; // data URLs (image/png or image/jpeg)
  sourceLabel?: string;
  geminiFallbackModels?: string[];
}

export const GEMINI_DEFAULT_FALLBACK_MODELS = [
  'gemini-2.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
] as const;

export const GEMINI_OPTIONAL_NEXT_GEN_MODELS = [
  'gemini-4-argon',
  'gemini-4-hydrogen',
] as const;

export const GEMINI_AVAILABLE_MODELS: Array<{ value: string; label: string }> = [
  { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Fast & Multimodal)' },
  { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (Deep Reasoning)' },
  {
    value: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (Newer Fast Fallback)',
  },
  { value: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Newer Multimodal)' },
  { value: 'gemini-4-argon', label: 'Gemini 4 Argon (Next-Gen)' },
  { value: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Next-Gen)' },
];

const VALID_PRIORITIES = new Set<Priority>(['high', 'medium', 'low']);
const VALID_CONFIDENCE = new Set<Confidence>(['high', 'medium', 'low']);

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    return { mimeType: 'image/png', base64: dataUrl };
  }
  return { mimeType: match[1], base64: match[2] };
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeAssignmentOutput(raw: unknown): AIAssignmentOutput {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawDeadline =
    obj.deadline && typeof obj.deadline === 'object'
      ? (obj.deadline as Record<string, unknown>)
      : {};

  let isoDate: string | null =
    typeof rawDeadline.isoDate === 'string' && rawDeadline.isoDate.trim()
      ? rawDeadline.isoDate.trim()
      : null;

  if (isoDate) {
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) {
      isoDate = null;
    } else {
      isoDate = parsed.toISOString();
    }
  }

  const confidenceRaw =
    typeof rawDeadline.confidence === 'string'
      ? rawDeadline.confidence.toLowerCase()
      : 'low';
  const confidence: Confidence = VALID_CONFIDENCE.has(confidenceRaw as Confidence)
    ? (confidenceRaw as Confidence)
    : 'low';

  const rawSubtasks = Array.isArray(obj.subtasks) ? obj.subtasks : [];
  const subtasks: Subtask[] = rawSubtasks
    .map((item): Subtask | null => {
      if (!item || typeof item !== 'object') return null;
      const s = item as Record<string, unknown>;
      const title = typeof s.title === 'string' ? s.title.trim() : '';
      if (!title) return null;
      const est = Number(s.estimatedMinutes);
      const priorityRaw =
        typeof s.priority === 'string' ? s.priority.toLowerCase() : 'medium';

      return {
        id:
          typeof s.id === 'string' && s.id.trim()
            ? s.id.trim()
            : generateId(),
        title,
        description:
          typeof s.description === 'string' ? s.description.trim() : '',
        estimatedMinutes: Number.isFinite(est) && est > 0 ? Math.round(est) : 25,
        priority: VALID_PRIORITIES.has(priorityRaw as Priority)
          ? (priorityRaw as Priority)
          : 'medium',
        completed: false,
      };
    })
    .filter((s): s is Subtask => s !== null);

  if (subtasks.length === 0) {
    subtasks.push({
      id: generateId(),
      title: 'Review assignment prompt and outline deliverables',
      description: 'Read requirements carefully and list key rubric criteria.',
      estimatedMinutes: 30,
      priority: 'high',
      completed: false,
    });
  }

  const computedTotal = subtasks.reduce((sum, s) => sum + s.estimatedMinutes, 0);
  const rawTotal = Number(obj.totalEstimatedMinutes);
  const totalEstimatedMinutes =
    Number.isFinite(rawTotal) && rawTotal > 0 ? Math.round(rawTotal) : computedTotal;

  return {
    assignmentTitle:
      typeof obj.assignmentTitle === 'string' && obj.assignmentTitle.trim()
        ? obj.assignmentTitle.trim()
        : 'Untitled Assignment',
    courseOrSubject:
      typeof obj.courseOrSubject === 'string' && obj.courseOrSubject.trim()
        ? obj.courseOrSubject.trim()
        : null,
    deadline: {
      rawText:
        typeof rawDeadline.rawText === 'string' && rawDeadline.rawText.trim()
          ? rawDeadline.rawText.trim()
          : isoDate
            ? isoDate
            : 'Not specified',
      isoDate,
      confidence,
    },
    totalEstimatedMinutes,
    summary:
      typeof obj.summary === 'string' && obj.summary.trim()
        ? obj.summary.trim()
        : 'Actionable breakdown generated from the captured assignment prompt.',
    subtasks,
  };
}

function buildBreakdownSystemPrompt(): string {
  const now = new Date();
  const tzOffsetMin = -now.getTimezoneOffset();
  const sign = tzOffsetMin >= 0 ? '+' : '-';
  const absH = String(Math.floor(Math.abs(tzOffsetMin) / 60)).padStart(2, '0');
  const absM = String(Math.abs(tzOffsetMin) % 60).padStart(2, '0');

  return [
    'You are Assignable, an expert academic and productivity coach.',
    'Analyze the provided assignment prompt (screenshot, region snip, and/or PDF text) and return a structured JSON breakdown.',
    `Current reference timestamp: ${now.toISOString()} (local UTC offset ${sign}${absH}:${absM}).`,
    'Rules:',
    '1. Extract the exact assignment title and course/subject if visible (otherwise null).',
    '2. Extract any due date/time. Convert to full ISO 8601 string in isoDate when determinable (if year is omitted, infer the upcoming occurrence relative to the current timestamp; if time is omitted, default to 23:59 local time).',
    '3. If NO deadline is mentioned anywhere, set deadline.isoDate to null, deadline.rawText to "Not specified", and deadline.confidence to "low".',
    '4. Break the assignment into 4 to 10 concrete, chronological, action-oriented subtasks with realistic time estimates in minutes (typically 15 to 90 min each).',
    '5. Always set completed to false for every subtask.',
    '6. Keep summary concise (1-2 sentences describing the core deliverable).',
    '7. Output strict JSON matching the schema.',
  ].join('\n');
}

const ASSIGNMENT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'assignmentTitle',
    'courseOrSubject',
    'deadline',
    'totalEstimatedMinutes',
    'summary',
    'subtasks',
  ],
  properties: {
    assignmentTitle: { type: 'string' },
    courseOrSubject: { type: ['string', 'null'] },
    deadline: {
      type: 'object',
      additionalProperties: false,
      required: ['rawText', 'isoDate', 'confidence'],
      properties: {
        rawText: { type: 'string' },
        isoDate: { type: ['string', 'null'] },
        confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
      },
    },
    totalEstimatedMinutes: { type: 'number' },
    summary: { type: 'string' },
    subtasks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'id',
          'title',
          'description',
          'estimatedMinutes',
          'priority',
          'completed',
        ],
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          estimatedMinutes: { type: 'number' },
          priority: { type: 'string', enum: ['high', 'medium', 'low'] },
          completed: { type: 'boolean' },
        },
      },
    },
  },
};

const GEMINI_ASSIGNMENT_SCHEMA = {
  type: 'OBJECT',
  required: [
    'assignmentTitle',
    'deadline',
    'totalEstimatedMinutes',
    'summary',
    'subtasks',
  ],
  properties: {
    assignmentTitle: { type: 'STRING' },
    courseOrSubject: { type: 'STRING', nullable: true },
    deadline: {
      type: 'OBJECT',
      required: ['rawText', 'confidence'],
      properties: {
        rawText: { type: 'STRING' },
        isoDate: { type: 'STRING', nullable: true },
        confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
      },
    },
    totalEstimatedMinutes: { type: 'NUMBER' },
    summary: { type: 'STRING' },
    subtasks: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: [
          'id',
          'title',
          'description',
          'estimatedMinutes',
          'priority',
          'completed',
        ],
        properties: {
          id: { type: 'STRING' },
          title: { type: 'STRING' },
          description: { type: 'STRING' },
          estimatedMinutes: { type: 'NUMBER' },
          priority: { type: 'STRING', enum: ['high', 'medium', 'low'] },
          completed: { type: 'BOOLEAN' },
        },
      },
    },
  },
};

export function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

export function resolveGeminiModelChain(
  selectedModel: string,
  autoFallback: boolean,
  customFallbackModels?: string[],
): string[] {
  const primary = selectedModel.trim() || GEMINI_DEFAULT_FALLBACK_MODELS[0];
  if (!autoFallback) {
    return [primary];
  }

  const candidates = [
    primary,
    ...GEMINI_DEFAULT_FALLBACK_MODELS,
    ...(customFallbackModels ?? []),
  ];
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const candidate of candidates) {
    const clean = candidate.trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      ordered.push(clean);
    }
  }
  return ordered;
}

export function buildGeminiGenerationConfig(
  model: string,
  responseSchema: unknown,
): Record<string, unknown> {
  // Never send legacy thinkingBudget on Gemini 3.x / 4 models (causes HTTP 400).
  // Both 2.5 and 3/4 models support temperature + structured JSON schema output cleanly.
  const isNewerGen = /^gemini-(3|4)/i.test(model);
  if (isNewerGen) {
    return {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema,
    };
  }
  return {
    temperature: 0.2,
    responseMimeType: 'application/json',
    responseSchema,
  };
}

class GeminiHttpError extends Error {
  readonly status: number;
  readonly retryable: boolean;
  readonly model: string;

  constructor(status: number, model: string, message: string) {
    super(message);
    this.name = 'GeminiHttpError';
    this.status = status;
    this.model = model;
    this.retryable = status === 404 || status === 503;
  }
}

function linkAbortSignals(externalSignal?: AbortSignal): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  const onExternalAbort = () => controller.abort();
  if (externalSignal?.aborted) {
    controller.abort();
  } else {
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timeout);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

async function callGeminiSingle(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userText: string,
  images: string[],
  responseSchema: unknown,
  externalSignal?: AbortSignal,
): Promise<string> {
  if (externalSignal?.aborted) {
    throw new DOMException('Processing was cancelled.', 'AbortError');
  }
  const { signal, cleanup } = linkAbortSignals(externalSignal);

  const parts: Array<Record<string, unknown>> = [{ text: userText }];
  for (const img of images) {
    const { mimeType, base64 } = parseDataUrl(img);
    parts.push({
      inlineData: {
        mimeType,
        data: base64,
      },
    });
  }

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model,
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts,
          },
        ],
        generationConfig: buildGeminiGenerationConfig(model, responseSchema),
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      if (response.status === 400 && errorBody.toLowerCase().includes('api key')) {
        throw new GeminiHttpError(
          400,
          model,
          'Invalid Gemini API key. Please check your key in Settings.',
        );
      }
      if (response.status === 401 || response.status === 403) {
        throw new GeminiHttpError(
          response.status,
          model,
          'Unauthorized Gemini API key. Verify your key permissions in Settings.',
        );
      }
      if (response.status === 429) {
        throw new GeminiHttpError(
          429,
          model,
          'Gemini API rate limit or quota exceeded. Please wait and retry.',
        );
      }
      if (response.status === 404) {
        throw new GeminiHttpError(
          404,
          model,
          `Gemini model "${model}" is unavailable for this API key/project (404).`,
        );
      }
      if (response.status === 503) {
        throw new GeminiHttpError(
          503,
          model,
          `Gemini model "${model}" is temporarily overloaded (503).`,
        );
      }
      throw new GeminiHttpError(
        response.status,
        model,
        `Gemini API error (${response.status}): ${errorBody.slice(0, 200)}`,
      );
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }
    return text;
  } catch (err) {
    if (externalSignal?.aborted) {
      throw new DOMException('Processing was cancelled.', 'AbortError');
    }
    if (isAbortError(err)) {
      throw new Error('AI request timed out after 45 seconds. Please try again.');
    }
    throw err;
  } finally {
    cleanup();
  }
}

async function callGeminiWithFallback(
  apiKey: string,
  selectedModel: string,
  autoFallback: boolean,
  systemPrompt: string,
  userText: string,
  images: string[],
  responseSchema: unknown,
  externalSignal?: AbortSignal,
  customFallbackModels?: string[],
): Promise<{ text: string; modelUsed: string }> {
  const models = resolveGeminiModelChain(
    selectedModel,
    autoFallback,
    customFallbackModels,
  );

  let lastRetryableError: GeminiHttpError | null = null;

  for (let i = 0; i < models.length; i++) {
    const candidateModel = models[i];
    try {
      const text = await callGeminiSingle(
        apiKey,
        candidateModel,
        systemPrompt,
        userText,
        images,
        responseSchema,
        externalSignal,
      );
      return { text, modelUsed: candidateModel };
    } catch (err) {
      if (err instanceof GeminiHttpError) {
        if (err.retryable && i < models.length - 1) {
          lastRetryableError = err;
          continue;
        }
        if (err.retryable && models.length > 1) {
          throw new Error(
            `All Gemini fallback models failed (${models.join(' -> ')}): ${err.message}`,
          );
        }
      }
      throw err;
    }
  }

  throw lastRetryableError ?? new Error('No Gemini models available to fulfill request.');
}

async function callOpenAI(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userText: string,
  images: string[],
  schemaName: string,
  schema: unknown,
  externalSignal?: AbortSignal,
): Promise<string> {
  if (externalSignal?.aborted) {
    throw new DOMException('Processing was cancelled.', 'AbortError');
  }
  const { signal, cleanup } = linkAbortSignals(externalSignal);

  const userContent: Array<Record<string, unknown>> = [
    { type: 'text', text: userText },
    ...images.map((url) => ({
      type: 'image_url',
      image_url: { url, detail: 'high' },
    })),
  ];

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: schemaName,
            strict: true,
            schema,
          },
        },
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      if (response.status === 401 || response.status === 403) {
        throw new Error('Invalid OpenAI API key. Please check your key in Settings.');
      }
      if (response.status === 429) {
        throw new Error('OpenAI rate limit or billing quota exceeded.');
      }
      throw new Error(`OpenAI API error (${response.status}): ${errorBody.slice(0, 200)}`);
    }

    const payload = (await response.json()) as {
      choices?: Array<{
        message?: { content?: string | null };
      }>;
    };

    const text = payload.choices?.[0]?.message?.content;
    if (!text) {
      throw new Error('OpenAI returned an empty response.');
    }
    return text;
  } catch (err) {
    if (externalSignal?.aborted) {
      throw new DOMException('Processing was cancelled.', 'AbortError');
    }
    if (isAbortError(err)) {
      throw new Error('AI request timed out after 45 seconds. Please try again.');
    }
    throw err;
  } finally {
    cleanup();
  }
}

function getActiveCredentials(settings: UserSettings): {
  provider: UserSettings['provider'];
  apiKey: string;
  model: string;
} {
  const provider = settings.provider;
  const apiKey = settings.apiKeys[provider]?.trim() ?? '';
  const model = settings.models[provider];

  if (!apiKey) {
    const label = provider === 'gemini' ? 'Google Gemini' : 'OpenAI';
    throw new Error(
      `No ${label} API key found. Open Settings to enter your API key.`,
    );
  }

  return { provider, apiKey, model };
}

export async function analyzeAssignmentWithAI(
  input: AnalyzeAssignmentInput,
  settings: UserSettings,
  signal?: AbortSignal,
): Promise<AIAssignmentOutput> {
  if (signal?.aborted) {
    throw new DOMException('Processing was cancelled.', 'AbortError');
  }
  const { provider, apiKey, model } = getActiveCredentials(settings);
  const images = input.images ?? [];
  const textSnippet = input.text?.trim() ?? '';

  if (!textSnippet && images.length === 0) {
    throw new Error('Nothing to analyze — capture a screenshot or upload a PDF first.');
  }

  const systemPrompt = buildBreakdownSystemPrompt();
  const userSections: string[] = [];
  if (input.sourceLabel) {
    userSections.push(`Source context: ${input.sourceLabel}`);
  }
  if (textSnippet) {
    userSections.push(`Assignment text:\n${textSnippet.slice(0, 40000)}`);
  } else {
    userSections.push(
      'Extract all assignment requirements, due dates, and deliverables from the attached image(s) and produce the structured breakdown.',
    );
  }
  const userText = userSections.join('\n\n');

  let rawResponse: string;
  let modelUsed = model;

  if (provider === 'gemini') {
    const result = await callGeminiWithFallback(
      apiKey,
      model,
      settings.geminiAutoFallback ?? true,
      systemPrompt,
      userText,
      images,
      GEMINI_ASSIGNMENT_SCHEMA,
      signal,
      input.geminiFallbackModels,
    );
    rawResponse = result.text;
    modelUsed = result.modelUsed;
  } else {
    rawResponse = await callOpenAI(
      apiKey,
      model,
      systemPrompt,
      userText,
      images,
      'assignment_breakdown',
      ASSIGNMENT_JSON_SCHEMA,
      signal,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonFences(rawResponse));
  } catch {
    throw new Error('AI returned malformed JSON. Please retry the capture.');
  }

  return {
    ...normalizeAssignmentOutput(parsed),
    modelUsed,
  };
}

const SUBTASK_SPLIT_OPENAI_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['subtasks'],
  properties: {
    subtasks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'description', 'estimatedMinutes', 'priority'],
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          estimatedMinutes: { type: 'number' },
          priority: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
      },
    },
  },
};

const SUBTASK_SPLIT_GEMINI_SCHEMA = {
  type: 'OBJECT',
  required: ['subtasks'],
  properties: {
    subtasks: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['title', 'description', 'estimatedMinutes', 'priority'],
        properties: {
          title: { type: 'STRING' },
          description: { type: 'STRING' },
          estimatedMinutes: { type: 'NUMBER' },
          priority: { type: 'STRING', enum: ['high', 'medium', 'low'] },
        },
      },
    },
  },
};

async function requestSplitItems(
  systemPrompt: string,
  assignmentTitle: string,
  assignmentSummary: string,
  subtask: Subtask,
  settings: UserSettings,
): Promise<Array<Record<string, unknown>>> {
  const { provider, apiKey, model } = getActiveCredentials(settings);

  const userText = [
    `Assignment: ${assignmentTitle}`,
    `Summary: ${assignmentSummary}`,
    `Subtask to break down: "${subtask.title}" (${subtask.estimatedMinutes} min)`,
    subtask.description ? `Details: ${subtask.description}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const rawResponse =
    provider === 'gemini'
      ? (
          await callGeminiWithFallback(
            apiKey,
            model,
            settings.geminiAutoFallback ?? true,
            systemPrompt,
            userText,
            [],
            SUBTASK_SPLIT_GEMINI_SCHEMA,
          )
        ).text
      : await callOpenAI(
          apiKey,
          model,
          systemPrompt,
          userText,
          [],
          'subtask_split',
          SUBTASK_SPLIT_OPENAI_SCHEMA,
        );

  let parsed: { subtasks?: Array<Record<string, unknown>> };
  try {
    parsed = JSON.parse(stripJsonFences(rawResponse)) as {
      subtasks?: Array<Record<string, unknown>>;
    };
  } catch {
    throw new Error('Could not parse AI subtask breakdown.');
  }

  return Array.isArray(parsed.subtasks) ? parsed.subtasks : [];
}

export async function breakDownSubtaskWithAI(
  assignmentTitle: string,
  assignmentSummary: string,
  subtask: Subtask,
  settings: UserSettings,
): Promise<Subtask[]> {
  const systemPrompt =
    'You are Assignable. Break a single complex assignment subtask into 2 to 5 smaller, concrete, sequential steps with realistic minute estimates that roughly add up to the parent subtask effort.';

  const items = await requestSplitItems(
    systemPrompt,
    assignmentTitle,
    assignmentSummary,
    subtask,
    settings,
  );

  const children: Subtask[] = items
    .map((item): Subtask | null => {
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      if (!title) return null;
      const est = Number(item.estimatedMinutes);
      const priorityRaw =
        typeof item.priority === 'string' ? item.priority.toLowerCase() : subtask.priority;
      return {
        id: generateId(),
        title,
        description: typeof item.description === 'string' ? item.description.trim() : '',
        estimatedMinutes: Number.isFinite(est) && est > 0 ? Math.round(est) : 15,
        priority: VALID_PRIORITIES.has(priorityRaw as Priority)
          ? (priorityRaw as Priority)
          : subtask.priority,
        completed: false,
      };
    })
    .filter((s): s is Subtask => s !== null);

  if (children.length === 0) {
    throw new Error('AI did not return smaller subtasks. Try editing manually.');
  }

  return children;
}

export async function breakDownIntoMicroStepsWithAI(
  assignmentTitle: string,
  assignmentSummary: string,
  subtask: Subtask,
  settings: UserSettings,
): Promise<MicroStep[]> {
  const systemPrompt =
    'You are Assignable, an anti-procrastination coach. Break this single task into 2 to 5 tiny, ultra-concrete micro-steps (5 to 15 minutes each) that eliminate ambiguity and make starting effortless. Their minute estimates should reasonably add up to the parent task effort.';

  const items = await requestSplitItems(
    systemPrompt,
    assignmentTitle,
    assignmentSummary,
    subtask,
    settings,
  );

  const microSteps: MicroStep[] = items
    .map((item): MicroStep | null => {
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      if (!title) return null;
      const est = Number(item.estimatedMinutes);
      const clampedMins =
        Number.isFinite(est) && est > 0
          ? Math.max(3, Math.min(20, Math.round(est)))
          : 10;
      return {
        id: generateId(),
        title,
        estimatedMinutes: clampedMins,
        completed: false,
      };
    })
    .filter((m): m is MicroStep => m !== null)
    .slice(0, 5);

  if (microSteps.length === 0) {
    throw new Error('AI did not return micro-steps. Try the quick local template instead.');
  }

  return microSteps;
}
