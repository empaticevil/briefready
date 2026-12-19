import type { AnalysisItem, AttachedImage, BriefData } from '../types/brief';

function formatItemLine(i: AnalysisItem): string {
  const quoteSuffix = i.quote ? `\n  Quote: ${i.quote}${i.quoteVerified === true ? ' [exact quote verified]' : ''}` : '';
  const reasonSuffix = i.reason ? `\n  ${i.status === 'missing' ? 'Why: ' : 'Reason: '}${i.reason}` : '';
  const prioSuffix = i.priority ? `\n  Priority: ${i.priority}` : '';
  return `- [${i.id}] ${i.text}${quoteSuffix}${reasonSuffix}${prioSuffix}`;
}

export function formatBriefExport(brief: BriefData, imgs: AttachedImage[], md: boolean): string {
  const H = (t: string) => `${md ? `\n## ${t}` : `\n${t.toUpperCase()}`}\n`;
  const list = (arr: string[]) => (arr.length ? arr.join('\n') : 'None.');
  const of = (s: AnalysisItem['status']) => list(brief.items.filter((i) => i.status === s).map(formatItemLine));

  const coverageLines = (brief.coverage || []).map(
    (c) => `- [${c.state.toUpperCase()}] ${c.topic} (${c.priority}): ${c.detail}`
  );

  return (
    (md ? '# BriefReady draft brief\n' : 'BRIEFREADY DRAFT BRIEF\n') +
    H('Original request') +
    (brief.source || '(empty)') +
    '\n' +
    H('Confirmed requirements') +
    of('confirmed') +
    '\n' +
    H('Unclear wording') +
    of('unclear') +
    '\n' +
    H('Missing decisions (to be confirmed)') +
    of('missing') +
    '\n' +
    H('Deliverables checklist') +
    list(brief.checklist.map((c) => `- [${c.done ? 'x' : ' '}] ${c.text} (${c.ref})`)) +
    '\n' +
    H('Client questions') +
    list(brief.questions.map((q) => `- ${q.priority}: ${q.text} (resolves ${q.resolves})`)) +
    '\n' +
    (coverageLines.length ? H('14-category planning check') + list(coverageLines) + '\n' : '') +
    (imgs.length ? H('Attachments') + list(imgs.map((i) => `- ${i.name}`)) + '\n' : '')
  );
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 500);
}
