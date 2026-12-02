import JSZip from 'jszip';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Assignment } from '../../types';
import {
  analyzeAssignmentWithAI,
  buildGeminiGenerationConfig,
  GEMINI_DEFAULT_FALLBACK_MODELS,
  isAbortError,
  normalizeAssignmentOutput,
  resolveGeminiModelChain,
} from '../aiClient';
import {
  extractDocxSelectedSections,
  inspectDocxDocument,
} from '../docxParser';
import {
  formatPageSelectionRange,
  parsePageSelectionInput,
} from '../pageSelection';
import {
  buildIsoFromLocalParts,
  formatMinutes,
  getDeadlineBadge,
  getLocalDateTimeParts,
  sortAssignmentsByDeadline,
} from '../dateUtils';
import { assignmentToIcs, assignmentToMarkdown } from '../exporters';
import {
  applyBufferMinutes,
  DEFAULT_SETTINGS,
  normalizeBufferMultiplier,
} from '../storage';
import { groupSubtasksForDisplay } from '../subtaskGrouping';
import { getRuntimeUrl, isExtensionContext } from '../browserApi';
import { createManifest, getOutDir } from '../../../build.target.mjs';

const sampleAssignment: Assignment = {
  id: 'assign-1',
  assignmentTitle: 'Binary Search Tree Lab',
  courseOrSubject: 'CS 201',
  deadline: {
    rawText: 'Friday, Dec 4 at 11:59 PM',
    isoDate: '2026-12-04T23:59:00.000Z',
    confidence: 'high',
  },
  totalEstimatedMinutes: 90,
  summary: 'Implement BST insertion, deletion, and traversal unit tests.',
  subtasks: [
    {
      id: 't1',
      title: 'Read starter repository and rubric',
      description: 'Inspect Node struct and test harness.',
      estimatedMinutes: 20,
      priority: 'high',
      completed: true,
    },
    {
      id: 't2',
      title: 'Implement insert and delete methods',
      description: 'Handle 0, 1, and 2-child deletion cases.',
      estimatedMinutes: 70,
      priority: 'high',
      completed: false,
    },
  ],
  createdAt: '2026-11-30T08:00:00.000Z',
  updatedAt: '2026-11-30T08:00:00.000Z',
  sourceType: 'snip',
};

describe('dateUtils', () => {
  it('formats minutes into readable durations', () => {
    expect(formatMinutes(0)).toBe('0m');
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(60)).toBe('1h');
    expect(formatMinutes(95)).toBe('1h 35m');
  });

  it('computes deadline badges accurately', () => {
    const now = new Date('2026-12-01T12:00:00.000Z');
    expect(getDeadlineBadge(null, now).tone).toBe('none');
    expect(getDeadlineBadge('2026-11-30T12:00:00.000Z', now).label).toBe('Overdue by 1d');
    expect(getDeadlineBadge('2026-12-01T18:00:00.000Z', now).label).toBe('Due in 6h');
    expect(getDeadlineBadge('2026-12-03T18:00:00.000Z', now).label).toBe('Due in 2 days');
  });

  it('sorts assignments with nearest deadlines first and null last', () => {
    const noDeadline: Assignment = {
      ...sampleAssignment,
      id: 'a-none',
      deadline: { rawText: 'Not specified', isoDate: null, confidence: 'low' },
    };
    const sooner: Assignment = {
      ...sampleAssignment,
      id: 'a-soon',
      deadline: {
        rawText: 'Tomorrow',
        isoDate: '2026-12-01T23:59:00.000Z',
        confidence: 'high',
      },
    };
    const sorted = sortAssignmentsByDeadline([noDeadline, sampleAssignment, sooner]);
    expect(sorted.map((a) => a.id)).toEqual(['a-soon', 'assign-1', 'a-none']);
  });

  it('extracts and rebuilds local date-time parts for the deadline popup', () => {
    const fallback = new Date(2026, 10, 30, 14, 15);
    const defaultParts = getLocalDateTimeParts(null, fallback);
    expect(defaultParts).toEqual({
      year: 2026,
      monthIndex: 10,
      day: 30,
      hour24: 23,
      minute: 59,
    });

    const iso = buildIsoFromLocalParts({
      year: 2026,
      monthIndex: 11,
      day: 5,
      hour24: 17,
      minute: 30,
    });
    const roundTrip = getLocalDateTimeParts(iso);
    expect(roundTrip).toEqual({
      year: 2026,
      monthIndex: 11,
      day: 5,
      hour24: 17,
      minute: 30,
    });
  });
});

describe('exporters', () => {
  it('exports Markdown with buffer applied', () => {
    const md = assignmentToMarkdown(sampleAssignment, 1.25);
    expect(md).toContain('# Binary Search Tree Lab');
    expect(md).toContain('- [x] **Read starter repository and rubric** (25m)');
    expect(md).toContain('- [ ] **Implement insert and delete methods** (1h 28m)');
  });

  it('exports valid RFC 5545 ICS calendar with deadline and study blocks', () => {
    const now = new Date('2026-11-30T10:00:00.000Z');
    const ics = assignmentToIcs(sampleAssignment, 1.0, now);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:DUE: [CS 201] Binary Search Tree Lab');
    expect(ics).toContain('SUMMARY:Study: [CS 201] Implement insert and delete methods');
    expect(ics).toContain('END:VCALENDAR');
  });
});

describe('aiClient normalization & buffer', () => {
  it('normalizes partial AI output with safe defaults', () => {
    const normalized = normalizeAssignmentOutput({
      assignmentTitle: 'Essay Outline',
      courseOrSubject: null,
      deadline: { rawText: 'Not specified', isoDate: null, confidence: 'low' },
      totalEstimatedMinutes: 0,
      summary: 'Draft an analytical essay outline.',
      subtasks: [
        {
          id: '1',
          title: 'Choose thesis statement',
          description: 'Pick one primary text.',
          estimatedMinutes: 30,
          priority: 'high',
          completed: true, // AI should always start subtasks unchecked
        },
      ],
    });
    expect(normalized.deadline.isoDate).toBeNull();
    expect(normalized.totalEstimatedMinutes).toBe(30);
    expect(normalized.subtasks[0].completed).toBe(false);
  });

  it('applies preset and custom buffer multipliers cleanly', () => {
    expect(applyBufferMinutes(40, 1.0)).toBe(40);
    expect(applyBufferMinutes(40, 1.25)).toBe(50);
    expect(applyBufferMinutes(40, 1.5)).toBe(60);
    expect(applyBufferMinutes(40, 0.75)).toBe(30);
    expect(applyBufferMinutes(40, 2.0)).toBe(80);
    expect(applyBufferMinutes(0, 1.5)).toBe(0);

    expect(normalizeBufferMultiplier(0.1)).toBe(0.25);
    expect(normalizeBufferMultiplier(10)).toBe(4.0);
    expect(normalizeBufferMultiplier(1.374)).toBe(1.37);
    expect(normalizeBufferMultiplier('invalid', 1.25)).toBe(1.25);
  });

  it('aborts AI analysis immediately when cancelled via AbortSignal', async () => {
    const controller = new AbortController();
    controller.abort();

    let caught: unknown;
    try {
      await analyzeAssignmentWithAI(
        { text: 'Write a 2-page paper' },
        {
          ...DEFAULT_SETTINGS,
          apiKeys: { gemini: 'test-key', openai: '' },
        },
        controller.signal,
      );
    } catch (err) {
      caught = err;
    }

    expect(isAbortError(caught)).toBe(true);
  });
});

describe('subtaskGrouping', () => {
  it('alternates tones for main tasks and locks broken-down subtasks to their parent tone and heading', () => {
    const groups = groupSubtasksForDisplay([
      {
        id: 'm1',
        title: 'Research sources',
        description: '',
        estimatedMinutes: 30,
        priority: 'high',
        completed: false,
      },
      {
        id: 'c1',
        title: 'Sketch thesis',
        description: '',
        estimatedMinutes: 15,
        priority: 'medium',
        completed: false,
        groupId: 'm2',
        groupTitle: 'Draft outline',
        colorTone: 1,
      },
      {
        id: 'c2',
        title: 'List supporting evidence',
        description: '',
        estimatedMinutes: 20,
        priority: 'medium',
        completed: false,
        groupId: 'm2',
        groupTitle: 'Draft outline',
        colorTone: 1,
      },
      {
        id: 'm3',
        title: 'Write final draft',
        description: '',
        estimatedMinutes: 45,
        priority: 'high',
        completed: false,
      },
    ]);

    expect(groups).toHaveLength(3);
    expect(groups[0]).toMatchObject({ mainIndex: 1, tone: 0, isBrokenDown: false });
    expect(groups[0].items[0].stepLabel).toBe('Task 1');

    expect(groups[1]).toMatchObject({
      mainIndex: 2,
      tone: 1,
      groupTitle: 'Draft outline',
      isBrokenDown: true,
    });
    expect(groups[1].items.map((i) => i.stepLabel)).toEqual(['Step 2.1', 'Step 2.2']);

    expect(groups[2]).toMatchObject({ mainIndex: 3, tone: 0, isBrokenDown: false });
    expect(groups[2].items[0].stepLabel).toBe('Task 3');
  });
});

describe('multi-browser manifest & runtime helpers', () => {
  it('generates browser-specific MV3 manifests and outDirs', () => {
    expect(getOutDir('chrome')).toBe('dist-chrome');
    expect(getOutDir('edge')).toBe('dist-edge');
    expect(getOutDir('firefox')).toBe('dist-firefox');

    const chromeManifest = createManifest('chrome');
    const edgeManifest = createManifest('edge');
    const firefoxManifest = createManifest('firefox');

    // Browser-neutral store metadata, <=132 char Chrome policy description, version 1.0.1, no update_url
    for (const m of [chromeManifest, edgeManifest, firefoxManifest]) {
      expect(m.manifest_version).toBe(3);
      expect(m.version).toBe('1.0.1');
      expect(m.description.length).toBeLessThanOrEqual(132);
      expect(m.name).not.toMatch(/chrome|edge|firefox/i);
      expect(m.description).not.toMatch(/chrome|edge|firefox/i);
      expect('update_url' in m).toBe(false);
    }

    // Chrome & Edge use side_panel + sidePanel permission + service_worker
    expect(chromeManifest.permissions).toContain('sidePanel');
    expect(chromeManifest.side_panel?.default_path).toBe('sidepanel.html');
    expect(chromeManifest.background?.service_worker).toBe('background.js');
    expect(edgeManifest.permissions).toContain('sidePanel');
    expect(edgeManifest.side_panel?.default_path).toBe('sidepanel.html');

    // Firefox uses sidebar_action, omits sidePanel permission, sets gecko ID and background scripts
    expect(firefoxManifest.permissions).not.toContain('sidePanel');
    expect(firefoxManifest.sidebar_action?.default_panel).toBe('sidepanel.html');
    expect(firefoxManifest.background?.scripts).toEqual(['background.js']);
    expect(firefoxManifest.browser_specific_settings?.gecko?.id).toBe(
      'assignable@iyaadc.github.io',
    );
  });

  it('safely handles non-extension test environments in browserApi', () => {
    expect(isExtensionContext()).toBe(false);
    expect(getRuntimeUrl('assets/pdf.worker.min.mjs')).toBe(
      '/assets/pdf.worker.min.mjs',
    );
  });
});

describe('Gemini fallback chain', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const validGeminiResponse = (title = 'Fallback Assignment') =>
    new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    assignmentTitle: title,
                    courseOrSubject: 'CS 101',
                    deadline: {
                      rawText: 'Not specified',
                      isoDate: null,
                      confidence: 'low',
                    },
                    totalEstimatedMinutes: 30,
                    summary: 'Complete the lab.',
                    subtasks: [
                      {
                        id: 's1',
                        title: 'Read prompt',
                        description: 'Check requirements.',
                        estimatedMinutes: 30,
                        priority: 'high',
                        completed: false,
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );

  it('builds ordered fallback chain and pins single model when disabled', () => {
    expect(resolveGeminiModelChain('gemini-2.5-flash', true)).toEqual([
      ...GEMINI_DEFAULT_FALLBACK_MODELS,
    ]);
    expect(
      resolveGeminiModelChain('gemini-2.5-flash', true, [
        'gemini-4-argon',
        'gemini-4-hydrogen',
      ]),
    ).toEqual([
      'gemini-2.5-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-4-argon',
      'gemini-4-hydrogen',
    ]);
    expect(resolveGeminiModelChain('gemini-2.5-flash', false)).toEqual([
      'gemini-2.5-flash',
    ]);
  });

  it('omits thinkingBudget on newer Gemini 3/4 generationConfig', () => {
    for (const m of [
      'gemini-2.5-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-4-argon',
      'gemini-4-hydrogen',
    ]) {
      const cfg = buildGeminiGenerationConfig(m, { type: 'OBJECT' });
      expect('thinkingBudget' in cfg).toBe(false);
      expect('thinkingConfig' in cfg).toBe(false);
      expect(cfg.responseMimeType).toBe('application/json');
    }
  });

  it('falls back from gemini-2.5-flash on HTTP 404 to gemini-3.5-flash-lite', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('Model not found', { status: 404 }))
      .mockResolvedValueOnce(validGeminiResponse('Recovered on 3.5'));
    vi.stubGlobal('fetch', fetchMock);

    const result = await analyzeAssignmentWithAI(
      { text: 'Build a calculator app' },
      {
        ...DEFAULT_SETTINGS,
        provider: 'gemini',
        geminiAutoFallback: true,
        apiKeys: { gemini: 'test-gemini-key', openai: '' },
      },
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/models/gemini-2.5-flash:');
    expect(String(fetchMock.mock.calls[1][0])).toContain(
      '/models/gemini-3.5-flash-lite:',
    );
    expect(result.modelUsed).toBe('gemini-3.5-flash-lite');
    expect(result.assignmentTitle).toBe('Recovered on 3.5');
  });

  it('falls back across HTTP 503 errors to gemini-3.8-flash', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('Overloaded', { status: 503 }))
      .mockResolvedValueOnce(new Response('Overloaded', { status: 503 }))
      .mockResolvedValueOnce(validGeminiResponse('Recovered on 3.8'));
    vi.stubGlobal('fetch', fetchMock);

    const result = await analyzeAssignmentWithAI(
      { text: 'Write an essay' },
      {
        ...DEFAULT_SETTINGS,
        provider: 'gemini',
        geminiAutoFallback: true,
        apiKeys: { gemini: 'test-gemini-key', openai: '' },
      },
    );

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[2][0])).toContain('/models/gemini-3.8-flash:');
    expect(result.modelUsed).toBe('gemini-3.8-flash');
  });

  it('does NOT retry fallback models on 401 or 429 errors', async () => {
    const fetch401 = vi
      .fn()
      .mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }));
    vi.stubGlobal('fetch', fetch401);

    await expect(
      analyzeAssignmentWithAI(
        { text: 'Lab 1' },
        {
          ...DEFAULT_SETTINGS,
          provider: 'gemini',
          geminiAutoFallback: true,
          apiKeys: { gemini: 'bad-key', openai: '' },
        },
      ),
    ).rejects.toThrow(/Unauthorized Gemini API key/i);
    expect(fetch401).toHaveBeenCalledTimes(1);

    const fetch429 = vi
      .fn()
      .mockResolvedValueOnce(new Response('Rate limit', { status: 429 }));
    vi.stubGlobal('fetch', fetch429);

    await expect(
      analyzeAssignmentWithAI(
        { text: 'Lab 1' },
        {
          ...DEFAULT_SETTINGS,
          provider: 'gemini',
          geminiAutoFallback: true,
          apiKeys: { gemini: 'rate-limited-key', openai: '' },
        },
      ),
    ).rejects.toThrow(/rate limit or quota exceeded/i);
    expect(fetch429).toHaveBeenCalledTimes(1);
  });
});

describe('pageSelection & docxParser', () => {
  it('parses and formats page selection ranges cleanly', () => {
    expect(parsePageSelectionInput('1, 3-5, 3, 99', 6)).toEqual([1, 3, 4, 5]);
    expect(parsePageSelectionInput('5-2', 6)).toEqual([2, 3, 4, 5]);
    expect(parsePageSelectionInput('0, -1, abc', 6)).toEqual([]);
    expect(formatPageSelectionRange([1, 3, 4, 5, 7])).toBe('1, 3-5, 7');
    expect(formatPageSelectionRange([])).toBe('');
  });

  it('inspects .docx files across page breaks & tables and extracts selected sections', async () => {
    const zip = new JSZip();
    zip.file(
      'word/header1.xml',
      `<w:hdr><w:p><w:r><w:t>CS 310 &amp; Lab 4</w:t></w:r></w:p></w:hdr>`,
    );
    zip.file(
      'word/document.xml',
      `<w:document><w:body>
        <w:p><w:r><w:t>Page one instructions</w:t></w:r></w:p>
        <w:p><w:r><w:br w:type="page"/></w:r></w:p>
        <w:p><w:r><w:t>Page two rubric</w:t></w:r></w:p>
        <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Part A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>50 pts</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
        <w:p><w:r><w:lastRenderedPageBreak/><w:t>Page three appendix</w:t></w:r></w:p>
      </w:body></w:document>`,
    );

    const buffer = await zip.generateAsync({ type: 'arraybuffer' });
    const inspected = await inspectDocxDocument(buffer);

    expect(inspected.pageCount).toBe(3);
    expect(inspected.headerText).toBe('CS 310 & Lab 4');
    expect(inspected.pages[0].text).toContain('Page one instructions');
    expect(inspected.pages[1].text).toContain('Page two rubric');
    expect(inspected.pages[1].text).toContain('Part A | 50 pts');
    expect(inspected.pages[2].text).toContain('Page three appendix');

    const selectedText = extractDocxSelectedSections(inspected, [1, 3]);
    expect(selectedText).toContain('CS 310 & Lab 4');
    expect(selectedText).toContain('Page one instructions');
    expect(selectedText).not.toContain('Page two rubric');
    expect(selectedText).toContain('Page three appendix');
  });
});
