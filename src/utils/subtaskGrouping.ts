import type { Subtask } from '../types';

export interface SubtaskDisplayItem {
  subtask: Subtask;
  flatIndex: number;
  stepLabel: string;
}

export interface SubtaskDisplayGroup {
  key: string;
  mainIndex: number;
  tone: 0 | 1;
  groupTitle: string;
  isBrokenDown: boolean;
  items: SubtaskDisplayItem[];
}

export function groupSubtasksForDisplay(
  subtasks: Subtask[],
): SubtaskDisplayGroup[] {
  const groups: SubtaskDisplayGroup[] = [];

  subtasks.forEach((subtask, flatIndex) => {
    const key = subtask.groupId
      ? `group:${subtask.groupId}`
      : `single:${subtask.id}`;

    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.key === key) {
      lastGroup.items.push({
        subtask,
        flatIndex,
        stepLabel: '',
      });
      return;
    }

    const mainIndex = groups.length + 1;
    const fallbackTone = (groups.length % 2) as 0 | 1;
    const tone: 0 | 1 = subtask.colorTone ?? fallbackTone;

    groups.push({
      key,
      mainIndex,
      tone,
      groupTitle: subtask.groupTitle ?? subtask.title,
      isBrokenDown: Boolean(subtask.groupId),
      items: [
        {
          subtask,
          flatIndex,
          stepLabel: '',
        },
      ],
    });
  });

  for (const group of groups) {
    const useSubstepLabels = group.isBrokenDown || group.items.length > 1;
    group.items.forEach((item, idx) => {
      item.stepLabel = useSubstepLabels
        ? `Step ${group.mainIndex}.${idx + 1}`
        : `Task ${group.mainIndex}`;
    });
  }

  return groups;
}

/**
 * Formats a raw step label ("Task 1", "Step 2.1") into a compact
 * ruled-index number ("01", "02.1") for tabular margin alignment.
 */
export function formatRuleIndex(stepLabel: string): string {
  const stepMatch = /^Step\s+(\d+)\.(\d+)$/i.exec(stepLabel.trim());
  if (stepMatch) {
    return `${stepMatch[1].padStart(2, '0')}.${stepMatch[2]}`;
  }
  const taskMatch = /^Task\s+(\d+)$/i.exec(stepLabel.trim());
  if (taskMatch) {
    return taskMatch[1].padStart(2, '0');
  }
  return stepLabel;
}
