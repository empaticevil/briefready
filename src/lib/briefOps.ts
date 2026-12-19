import type { AnalysisItem, BriefData, ChecklistItem, ItemStatus, Priority } from '../types/brief';

const pad = (n: number) => String(n).padStart(2, '0');

export function emptyBrief(): BriefData {
  return { source: '', items: [], checklist: [], questions: [], coverage: [] };
}

export function nextItemId(items: AnalysisItem[], status: ItemStatus): string {
  const pre = status === 'confirmed' ? 'C' : status === 'unclear' ? 'U' : 'M';
  let n = 1;
  while (items.some((i) => i.id === `${pre}-${pad(n)}`)) n += 1;
  return `${pre}-${pad(n)}`;
}

/**
 * Synchronizes checklist order and text with confirmed items while preserving `done` flags
 * and keeping any manually added checklist entries intact.
 */
export function syncChecklist(items: AnalysisItem[], prevChecklist: ChecklistItem[]): ChecklistItem[] {
  const confirmed = items.filter((i) => i.status === 'confirmed');
  const prevByRef = new Map<string, ChecklistItem>();
  for (const c of prevChecklist) {
    prevByRef.set(c.ref, c);
  }

  const synced: ChecklistItem[] = confirmed.map((it) => {
    const existing = prevByRef.get(it.id);
    return {
      id: existing?.id || `chk-${it.id}`,
      text: it.text,
      ref: it.id,
      done: existing ? existing.done : false,
    };
  });

  // Keep standalone manual checklist items that aren't tied to an AnalysisItem id
  for (const c of prevChecklist) {
    if (c.ref === 'MANUAL') {
      synced.push(c);
    }
  }
  return synced;
}

export function reorderWithinStatus(
  brief: BriefData,
  status: ItemStatus,
  fromId: string,
  toId: string
): BriefData {
  if (!fromId || !toId || fromId === toId) return brief;
  const group = brief.items.filter((i) => i.status === status);
  const fromIdx = group.findIndex((i) => i.id === fromId);
  const toIdx = group.findIndex((i) => i.id === toId);
  if (fromIdx < 0 || toIdx < 0) return brief;

  const reorderedGroup = [...group];
  const [moved] = reorderedGroup.splice(fromIdx, 1);
  reorderedGroup.splice(toIdx, 0, moved);

  let gi = 0;
  const nextItems = brief.items.map((item) => (item.status === status ? reorderedGroup[gi++] : item));

  return {
    ...brief,
    items: nextItems,
    checklist: status === 'confirmed' ? syncChecklist(nextItems, brief.checklist) : brief.checklist,
  };
}

export function moveItemStep(brief: BriefData, itemId: string, delta: -1 | 1): BriefData {
  const target = brief.items.find((i) => i.id === itemId);
  if (!target) return brief;
  const group = brief.items.filter((i) => i.status === target.status);
  const idx = group.findIndex((i) => i.id === itemId);
  const nextIdx = idx + delta;
  if (nextIdx < 0 || nextIdx >= group.length) return brief;
  return reorderWithinStatus(brief, target.status, itemId, group[nextIdx].id);
}

export function moveQuestionStep(brief: BriefData, index: number, delta: -1 | 1): BriefData {
  const nextIdx = index + delta;
  if (nextIdx < 0 || nextIdx >= brief.questions.length) return brief;
  const qs = [...brief.questions];
  const [moved] = qs.splice(index, 1);
  qs.splice(nextIdx, 0, moved);
  return { ...brief, questions: qs };
}

export function moveChecklistStep(brief: BriefData, index: number, delta: -1 | 1): BriefData {
  const nextIdx = index + delta;
  if (nextIdx < 0 || nextIdx >= brief.checklist.length) return brief;
  const list = [...brief.checklist];
  const [moved] = list.splice(index, 1);
  list.splice(nextIdx, 0, moved);
  return { ...brief, checklist: list };
}

export function updateItemText(brief: BriefData, id: string, text: string): BriefData {
  const nextItems = brief.items.map((it) => (it.id === id ? { ...it, text, edited: true } : it));
  return {
    ...brief,
    items: nextItems,
    checklist: syncChecklist(nextItems, brief.checklist),
  };
}

export function updateItemReason(brief: BriefData, id: string, reason: string): BriefData {
  const nextItems = brief.items.map((it) => (it.id === id ? { ...it, reason, edited: true } : it));
  return { ...brief, items: nextItems };
}

export function updateItemPriority(brief: BriefData, id: string, priority: Priority): BriefData {
  const nextItems = brief.items.map((it) => (it.id === id ? { ...it, priority } : it));
  const nextQuestions = brief.questions.map((q) => (q.resolves === id ? { ...q, priority } : q));
  return { ...brief, items: nextItems, questions: nextQuestions };
}

export function changeItemStatus(brief: BriefData, id: string, newStatus: ItemStatus): BriefData {
  const existing = brief.items.find((i) => i.id === id);
  if (!existing || existing.status === newStatus) return brief;

  const nextItems = brief.items.map((it) => {
    if (it.id !== id) return it;
    return {
      ...it,
      status: newStatus,
      priority: newStatus === 'missing' ? it.priority || 'P2' : it.priority,
      edited: true,
    };
  });

  // Moving to confirmed removes any auto-question resolving this item; checklist syncs automatically
  const nextQuestions =
    newStatus === 'confirmed'
      ? brief.questions.filter((q) => q.resolves !== id)
      : brief.questions;

  return {
    ...brief,
    items: nextItems,
    checklist: syncChecklist(nextItems, brief.checklist),
    questions: nextQuestions,
  };
}

export function removeItem(brief: BriefData, id: string): BriefData {
  const nextItems = brief.items.filter((i) => i.id !== id);
  return {
    ...brief,
    items: nextItems,
    checklist: brief.checklist.filter((c) => c.ref !== id),
    questions: brief.questions.filter((q) => q.resolves !== id),
  };
}

export function addItem(brief: BriefData, status: ItemStatus, customText?: string): { brief: BriefData; id: string } {
  const id = nextItemId(brief.items, status);
  const text =
    customText?.trim() ||
    (status === 'missing' ? 'New decision (to be confirmed)' : status === 'unclear' ? 'New unclear item' : 'New requirement');
  const item: AnalysisItem = {
    id,
    status,
    text,
    reason: 'Added by you',
    confidence: 'user',
    ...(status === 'missing' ? { priority: 'P2' as Priority } : {}),
  };
  const nextItems = [...brief.items, item];
  const nextQuestions =
    status === 'missing'
      ? [...brief.questions, { id: `q-${id}`, priority: 'P2' as Priority, text: `Please clarify: ${text}`, resolves: id }]
      : brief.questions;

  return {
    id,
    brief: {
      ...brief,
      items: nextItems,
      checklist: syncChecklist(nextItems, brief.checklist),
      questions: nextQuestions,
    },
  };
}
