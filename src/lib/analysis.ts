import type {
  AnalysisItem,
  BriefData,
  CategoryCoverage,
  CategoryState,
  ChecklistItem,
  ClientQuestion,
  Priority,
} from '../types/brief';

export const MAX_REQUEST_CHARS = 50000;

export const SAMPLE_REQUEST =
  'Build a modern website quickly. I need a portfolio for my photography studio with a contact form and an image gallery. It should be responsive. I will provide the photos myself.';

export const URBANWEAR_SAMPLE = `Hello,

I need a professional e-commerce website for my clothing brand called UrbanWear India. The website should have a modern, premium-looking design with a black-and-white colour combination.

The website should include Home, About Us, Shop, Product Details, Contact Us, Login and Registration pages. Customers should be able to browse products, search by category, add products to their shopping cart and place orders.

I want an admin dashboard where I can add, edit and remove products, manage customer orders and view registered users. The website must work properly on mobile phones, tablets and desktops.

I will provide the company logo, product photographs and product descriptions. You are responsible for designing the remaining graphics and writing the website content.

The website should support English initially. Kannada language support may be added in the future if the additional cost is reasonable.

I have a budget of ₹45,000, and I expect the project to be completed within 30 days. Please include two rounds of revisions in the project.

I already own a domain name, but I have not purchased hosting. Please recommend a suitable hosting provider and explain the additional hosting charges.

Do not integrate any payment gateway until I approve the final payment integration cost. Razorpay can be considered later.

The website must load quickly, have basic SEO, secure customer registration and proper form validation. I also want the complete source code after project completion.

Please share the estimated timeline, project requirements, missing information and total development cost before starting.`;

const pad = (n: number) => String(n).padStart(2, '0');

export interface VagueDef {
  term: string;
  why: string;
}

export const VAGUE_TERMS: VagueDef[] = [
  { term: 'modern', why: 'has no fixed visual or technical meaning without design references.' },
  { term: 'premium-looking', why: 'is subjective without approved brand or visual references.' },
  { term: 'premium', why: 'is subjective without examples showing expected visual finish.' },
  { term: 'simple', why: 'does not define the exact feature set or boundaries.' },
  { term: 'quickly', why: 'sets no firm completion date, SLA or load-time metric.' },
  { term: 'asap', why: 'sets no specific delivery date or milestone.' },
  { term: 'soon', why: 'sets no specific delivery date or milestone.' },
  { term: 'user-friendly', why: 'is not measurable without usability criteria or flows.' },
  { term: 'professional', why: 'is subjective without approved examples or brand references.' },
  { term: 'clean', why: 'is subjective without layout or visual references.' },
  { term: 'sleek', why: 'is subjective without visual references.' },
  { term: 'minimal', why: 'does not specify exact visual density or sections.' },
  { term: 'responsive', why: 'does not specify target breakpoints, devices or orientations.' },
  { term: 'fast', why: 'is not measurable without a target metric (e.g. LCP under 2.5s).' },
  { term: 'secure', why: 'does not identify required security standards, threats or controls.' },
  { term: 'scalable', why: 'does not state expected traffic, users or growth volume.' },
  { term: 'creative', why: 'is subjective without references or creative direction.' },
  { term: 'eye-catching', why: 'is subjective without visual examples.' },
  { term: 'flexible', why: 'does not define which content or features must be configurable.' },
  { term: 'beautiful', why: 'is subjective without visual references.' },
  { term: 'best', why: 'has no measurable comparison criteria.' },
  { term: 'full-featured', why: 'does not enumerate the exact required features.' },
  { term: 'intuitive', why: 'needs observable usability criteria or user flows.' },
  { term: 'high quality', why: 'needs measurable quality or acceptance criteria.' },
  { term: 'top-notch', why: 'is subjective without objective acceptance criteria.' },
  { term: 'world-class', why: 'is subjective without concrete benchmarks.' },
  { term: 'robust', why: 'does not specify reliability, uptime or error-handling targets.' },
  { term: 'seamless', why: 'does not define the exact user flow or integration behavior.' },
  { term: 'dynamic', why: 'does not state what data changes or how it is managed.' },
  { term: 'optimize', why: 'does not state which metric or target should improve.' },
  { term: 'efficient', why: 'does not define a measurable target.' },
  { term: 'cheap', why: 'does not state a numeric budget ceiling.' },
  { term: 'reasonable', why: 'sets no numeric cost ceiling or approval threshold.' },
  { term: 'affordable', why: 'does not state a numeric budget range.' },
  { term: 'suitable', why: 'does not specify selection criteria (cost, region, uptime, support).' },
  { term: 'proper', why: 'does not specify concrete validation rules or standards.' },
  { term: 'basic', why: 'does not list exactly what is included or excluded.' },
  { term: 'standard', why: 'does not specify which standard or baseline applies.' },
  { term: 'etc', why: 'leaves additional items open-ended and unpriced.' },
  { term: 'and more', why: 'leaves remaining scope open-ended.' },
  { term: 'similar', why: 'does not name exact features or pages to include.' },
  { term: 'roughly', why: 'sets an approximate rather than firm figure.' },
  { term: 'approx', why: 'sets an approximate rather than firm figure.' },
];

export interface TopicRule {
  id: string;
  topic: string;
  p: Priority;
  re: RegExp;
  partialRe?: RegExp;
  whyMissing: string;
  whyPartial: string;
  qMissing: string;
  qPartial: string;
}

export const PLANNING_TOPICS: TopicRule[] = [
  {
    id: 'pages-scope',
    topic: 'Pages and scope',
    p: 'P1',
    re: /\b(pages?|screens?|views?|sections?|single[- ]page|multi[- ]page|site ?map|home|about us|shop|product details|contact us|landing page|portfolio|dashboard)\b/i,
    whyMissing: 'The page count, screen list and overall scope are not explicit.',
    whyPartial: 'Some pages or sections are mentioned, but the complete sitemap or page count may still need confirmation.',
    qMissing: 'Which exact pages or screens are required, and how many of each?',
    qPartial: 'Are the listed pages the complete launch sitemap, or are additional pages (such as FAQ, Policies, Checkout, or Order History) required?',
  },
  {
    id: 'core-features',
    topic: 'Core features',
    p: 'P1',
    re: /\b(features?|functionality|workflow|login|registration|sign[- ]?up|browse|search|filter|shopping cart|cart|place orders?|checkout|admin dashboard|manage (?:customer )?orders|view registered users|booking|upload|notification|contact form|gallery)\b/i,
    whyMissing: 'The functional scope and user actions are not sufficiently enumerated.',
    whyPartial: 'Key features are mentioned, but edge cases and launch-day workflows need confirmation.',
    qMissing: 'Which user actions and features must work at launch?',
    qPartial: 'Should all listed features launch in phase 1, and what specific order/search/admin workflows are required (e.g. filters, stock tracking, order status emails)?',
  },
  {
    id: 'deadline-milestones',
    topic: 'Deadline and milestones',
    p: 'P1',
    re: /\b(deadline|due date|launch date|deliver by|timeline|completed? within \d+\s*(?:days?|weeks?|months?)|within \d+\s*(?:days?|weeks?|months?)|by (?:\d|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next week|end of))\b/i,
    whyMissing: 'No firm completion date or milestone schedule is stated.',
    whyPartial: 'A general duration or target is mentioned, but start date and interim review milestones are not fixed.',
    qMissing: 'What is the required delivery date, and are there interim milestones?',
    qPartial: 'When does the delivery clock start (e.g. after deposit and asset handover), and what interim milestone review dates do you expect?',
  },
  {
    id: 'budget-payment',
    topic: 'Budget and payment',
    p: 'P1',
    re: /\b(budget|total development cost|development cost|cost|price|rate|quote|invoice|deposit|milestone payment)\b|[₹$€£]\s?\d/i,
    partialRe: /\b(payment schedule|gst|tax(?:es)?|deposit|advance|milestone payment|installments?)\b/i,
    whyMissing: 'Budget ceiling, currency and payment terms are not specified.',
    whyPartial: 'A budget amount is mentioned, but payment schedule, taxes and excluded third-party costs need confirmation.',
    qMissing: 'What is the approved budget, currency, and payment schedule?',
    qPartial: 'Does the stated budget include taxes (e.g. GST) and third-party costs (hosting, payment gateway), and what payment schedule/milestones do you prefer?',
  },
  {
    id: 'content-ownership',
    topic: 'Content ownership',
    p: 'P1',
    re: /\b(?:i|we|client|you|team)\s+(?:will|can|am|are)\s+(?:provide|supply|write|send|responsible for)|(?:content|copy|text|images?|photos?|photographs?|descriptions?|logo|graphics?|assets?)\s+(?:provided|supplied|written|by me)\b/i,
    partialRe: /\b(deadline for content|asset handover|final approval)\b/i,
    whyMissing: 'Responsibility for copy, images, logos and other assets is unclear.',
    whyPartial: 'Content responsibilities are stated, but delivery dates and approval turnaround for assets are not defined.',
    qMissing: 'Who supplies and approves the text, images, videos and other content?',
    qPartial: 'When will all client-supplied assets (logo, photos, copy) be delivered, and who gives final approval on newly written content and graphics?',
  },
  {
    id: 'design-references',
    topic: 'Design references and brand',
    p: 'P2',
    re: /\b(references?|examples?|brand guide|style guide|design system|inspiration|colou?r (?:palette|combination|scheme)|typography|fonts?|figma|black[- ]and[- ]white|dark mode)\b/i,
    partialRe: /\b(references?|examples?|brand guide|style guide|figma|fonts?|typography)\b/i,
    whyMissing: 'No usable design reference, brand guide or colour direction is identified.',
    whyPartial: 'A colour direction is noted, but approved visual references, typography and brand guidelines are still missing.',
    qMissing: 'Can you share approved design references, brand assets, fonts and colour guidelines?',
    qPartial: 'Can you share 2–3 reference websites, typography/font preferences, and brand guidelines to align the visual design?',
  },
  {
    id: 'acceptance-criteria',
    topic: 'Acceptance criteria',
    p: 'P1',
    re: /\b(acceptance criteria|approved when|sign[- ]?off|success criteria|must pass|completion criteria|definition of done|done means|core web vitals|lighthouse)\b/i,
    whyMissing: 'There is no objective definition of completion or measurable launch target.',
    whyPartial: 'Quality goals are mentioned, but objective sign-off checks are not agreed.',
    qMissing: 'What measurable checks or outcomes must be met for final acceptance (e.g. page load target, SEO checks, test flows)?',
    qPartial: 'What measurable pass criteria define final sign-off (e.g. Lighthouse score, load time threshold, form/order test cases)?',
  },
  {
    id: 'revisions',
    topic: 'Revision rounds',
    p: 'P2',
    re: /\b(revisions?|revision rounds?|rounds? of revisions?|rounds? of changes|iterations?|feedback rounds?)\b/i,
    partialRe: /\b(extra revisions?|additional changes?|out[- ]of[- ]scope|change request|feedback turnaround)\b/i,
    whyMissing: 'The number and scope of revisions are not agreed.',
    whyPartial: 'The number of revision rounds is stated, but what counts as one round and how extra changes are billed need clarity.',
    qMissing: 'How many revision rounds are included, and how are extra changes handled?',
    qPartial: 'Should each revision round be consolidated feedback per stage, and how should extra revisions or out-of-scope requests be billed?',
  },
  {
    id: 'hosting-domain',
    topic: 'Hosting, domain and deployment',
    p: 'P2',
    re: /\b(hosting|hosted|domain(?: name)?|deployment|deploy|server|cloud|ssl|dns|vercel|netlify|aws|hostinger)\b/i,
    whyMissing: 'Hosting, domain ownership and deployment responsibility are unresolved.',
    whyPartial: 'Domain or hosting is mentioned, but hosting selection, SSL, billing ownership and launch deployment need confirmation.',
    qMissing: 'Who owns the domain and hosting account, and who handles deployment, SSL and renewals?',
    qPartial: 'Which hosting provider tier do you approve, who pays recurring hosting/SSL renewals, and who handles DNS/deployment at launch?',
  },
  {
    id: 'languages',
    topic: 'Languages and localization',
    p: 'P2',
    re: /\b(languages?|translation|locali[sz]ation|multilingual|english|hindi|kannada|spanish|french|tamil|telugu|marathi|arabic)\b/i,
    whyMissing: 'Required interface and content languages are not clear.',
    whyPartial: 'Initial language is mentioned, but future/secondary language scope, pricing or translation ownership is conditional.',
    qMissing: 'Which languages are required at launch, and who provides and approves translations?',
    qPartial: 'Do you want the architecture built translation-ready for future languages now, and who will provide/approve translations if added later?',
  },
  {
    id: 'compatibility',
    topic: 'Device and browser compatibility',
    p: 'P2',
    re: /\b(mobile(?: phones?)?|tablets?|desktops?|devices?|browsers?|chrome|safari|firefox|edge|breakpoints?|ios|android|responsive)\b/i,
    partialRe: /\b(chrome|safari|firefox|edge|ios|android|breakpoints?)\b/i,
    whyMissing: 'Target devices, screen sizes and browsers are not stated.',
    whyPartial: 'Target device categories are mentioned, but specific browser versions and responsive breakpoints are not specified.',
    qMissing: 'Which devices, screen sizes and browsers must be supported and tested?',
    qPartial: 'Are the latest two versions of Chrome, Safari, Edge and Firefox (mobile + desktop) the right test baseline, or are specific devices/older browsers required?',
  },
  {
    id: 'integrations',
    topic: 'Third-party integrations',
    p: 'P2',
    re: /\b(api|third[- ]party|integration|payment gateway|razorpay|stripe|paypal|google maps|crm|analytics|whatsapp|smtp|sms|oauth|webhook|email service|shipping api)\b/i,
    whyMissing: 'External services, access and integration responsibilities are not confirmed.',
    whyPartial: 'An integration is deferred or restricted pending approval; confirm launch-day checkout/manual flow and future provider credentials.',
    qMissing: 'Which external services must connect, who provides credentials, and are there API or subscription costs?',
    qPartial: 'Since payment integration is deferred, how should launch orders be completed (e.g. Cash on Delivery / manual invoice), and who will supply Razorpay/provider credentials later?',
  },
  {
    id: 'handover-ip',
    topic: 'File and asset ownership',
    p: 'P2',
    re: /\b(source files?|source code|repository|repo|github|figma file|editable files?|ownership|intellectual property|ip rights|licen[cs]e|handover)\b/i,
    whyMissing: 'Ownership and handover of source files, code and intellectual property are unclear.',
    whyPartial: 'Source code handover is requested, but repository transfer timing, license terms and design source files need confirmation.',
    qMissing: 'Who will own the source code, design files and deliverable IP, and what files are included in handover?',
    qPartial: 'Should source code be handed over via Git repository transfer or ZIP upon final payment, and are editable design source files also included?',
  },
  {
    id: 'accessibility',
    topic: 'Accessibility',
    p: 'P2',
    re: /\b(accessibility|wcag|screen[- ]reader|keyboard navigation|aria|alt text|contrast ratio|a11y)\b/i,
    whyMissing: 'Accessibility requirements and conformance target are not stated.',
    whyPartial: 'Accessibility is mentioned, but the exact conformance level and audit scope are not specified.',
    qMissing: 'Is a specific accessibility target required, such as WCAG 2.2 AA, keyboard support and screen-reader testing?',
    qPartial: 'Which accessibility standard and testing depth are required (e.g. WCAG 2.2 AA compliance, keyboard nav, screen-reader check)?',
  },
];

const GREETING_RE = /^(?:hi|hello|hey|dear|good\s+(?:morning|afternoon|evening)|greetings)\b[\w\s.,!-]{0,40}$/i;
const SIGNOFF_RE = /^(?:thanks|thank you|regards|best regards|warm regards|kind regards|sincerely|cheers|best|yours truly)\b[.,!\s]*$/i;
const EMAIL_HEADER_RE = /^(?:from|to|cc|bcc|date|sent|subject|reply-to)\s*:/i;

const NEGATION_RE = /\b(?:do not|don't|does not|doesn't|did not|didn't|will not|won't|cannot|can't|never|no payment|without|exclude|excluding|avoid|not yet|have not|has not|haven't|hasn't|undecided|tbd|not included)\b/i;
const CONDITIONAL_RE = /\b(?:if|unless|until|provided that|subject to|depending on|when approved|once approved|in case|pending approval|before starting|after approving)\b/i;
const OPTIONAL_RE = /\b(?:may be added|might|may|could|possibly|perhaps|ideally|preferably|would like to consider|can be considered|nice to have|optional|in the future|phase 2|later)\b/i;

const META_REQUEST_RE = /^(?:please\s+)?(?:share|send|provide|let me know)\s+.*(?:estimated timeline|project requirements|missing information|total development cost|proposal|quote)/i;

const CONCRETE_RE = /\b(?:website|web site|web app|application|app|landing page|portfolio|dashboard|store|e-commerce|ecommerce|report|logo|api|mobile app|blog|source code|pages?|graphics?)\b/i;
const FEATURE_RE = /\b(?:login|registration|sign ?up|search|filter|payment|checkout|contact form|chat|gallery|map|shopping cart|cart|admin|notification|comment|booking|upload|export|calendar|profile|authentication|seo|form validation|browse products|place orders?|manage customer orders|view registered users)\b/i;
const TIMELINE_RE = /\b(?:deadline|due date|launch date|within \d+\s*(?:days?|weeks?|months?)|completed? within|by\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}[/. -]\d{1,2}|\d{4}-\d{2}-\d{2}|january|february|march|april|may|june|july|august|september|october|november|december|next week|end of (?:the )?(?:month|week)))\b/i;
const BUDGET_RE = /\b(?:budget of|budget is|budget:?|total cost)\b|[₹$€£]\s?[\d,]+(?:\.\d+)?/i;
const REVISION_RE = /\b(?:\d+|one|two|three|four|five)\s+rounds?\s+of\s+revisions?\b|\brevisions?\s+(?:included|rounds?)\b/i;
const ASSET_RE = /\b(?:i|we|client|you)\s+(?:will|are responsible for)\s+(?:provide|supply|write|design|send|handle)|already own a domain|own the domain\b/i;
const SPECIFIC_RE = /\b(?:must|shall|required|need(?:s)?|want|expect|should (?:have|include|support|work|load)|will include|includes|consists of|please include|deliver|provide|build|create|develop|support|responsible for)\b/i;

export interface RawSegment {
  text: string;
  start: number;
  end: number;
  index: number;
}

const ABBREV_PROTECT = /\b(e\.g|i\.e|etc|mr|mrs|ms|dr|rs|vs|approx|incl|no|fig|vol|inc|ltd|co|st)\./gi;

/**
 * Splits a raw request (paragraphs, emails, bullets, numbered lists) into clean,
 * exact-offset source segments while preserving abbreviations and currency decimals.
 */
export function segmentRequest(source: string): RawSegment[] {
  const results: RawSegment[] = [];
  const lineRegex = /[^\r\n]+/g;
  let match: RegExpExecArray | null;
  const lines: Array<{ raw: string; start: number; end: number }> = [];

  while ((match = lineRegex.exec(source)) !== null) {
    lines.push({ raw: match[0], start: match.index, end: match.index + match[0].length });
  }

  let idx = 0;

  for (const line of lines) {
    const trimmed = line.raw.trim();
    if (!trimmed) continue;
    if (EMAIL_HEADER_RE.test(trimmed)) continue;
    if (GREETING_RE.test(trimmed)) continue;
    if (SIGNOFF_RE.test(trimmed)) continue;

    // Strip leading bullet/numbering marker while preserving exact offset in original source
    const bulletMatch = /^\s*(?:[-*•–—▪→]|\d+[.)]|[a-zA-Z][.)]|\(\d+\))\s+/.exec(line.raw);
    const contentOffset = bulletMatch ? line.start + bulletMatch[0].length : line.start + (line.raw.length - line.raw.trimStart().length);
    const contentText = source.slice(contentOffset, line.end).trimEnd();
    if (!contentText) continue;

    // Replace abbreviation dots & decimal dots with placeholders of the SAME length so offsets remain exact!
    const masked = contentText
      .replace(ABBREV_PROTECT, (m) => m.replace(/\./g, '\u0000'))
      .replace(/(\d)\.(\d)/g, '$1\u0000$2');

    // Split on sentence punctuation (. ! ? ;)
    const sentRe = /[^.!?;]+[.!?;]*/g;
    let sm: RegExpExecArray | null;
    while ((sm = sentRe.exec(masked)) !== null) {
      const slice = contentText.slice(sm.index, sm.index + sm[0].length);
      const leadingWs = slice.length - slice.trimStart().length;
      const clean = slice.trim();
      if (!clean || clean.length < 3) continue;
      if (GREETING_RE.test(clean) || SIGNOFF_RE.test(clean)) continue;

      const absStart = contentOffset + sm.index + leadingWs;
      const absEnd = absStart + clean.length;

      // Also split contrastive "..., but ..." clauses when one half is negated/gap and the other is positive
      const butMatch = /,\s+(?:but|however|although|except)\s+/i.exec(clean);
      if (butMatch) {
        const left = clean.slice(0, butMatch.index).trim();
        const rightStartInClean = butMatch.index + butMatch[0].length;
        const right = clean.slice(rightStartInClean).trim();
        const leftHasNeg = NEGATION_RE.test(left);
        const rightHasNeg = NEGATION_RE.test(right);
        if (left.length >= 10 && right.length >= 10 && leftHasNeg !== rightHasNeg) {
          const leftEnd = absStart + left.length;
          const rightAbsStart = absStart + rightStartInClean;
          const rightEnd = rightAbsStart + right.length;
          results.push({ text: left, start: absStart, end: leftEnd, index: ++idx });
          results.push({ text: right, start: rightAbsStart, end: rightEnd, index: ++idx });
          continue;
        }
      }

      results.push({ text: clean, start: absStart, end: absEnd, index: ++idx });
    }
  }

  return results;
}

/**
 * Verifies a quote literally appears in source text and returns exact character range.
 */
export function verifyExactQuote(source: string, rawQuote: string): {
  quote: string;
  quoteStart: number;
  quoteEnd: number;
  quoteVerified: boolean;
} {
  const clean = rawQuote.replace(/^[“"]+|[”"]+$/g, '').trim();
  const idx = source.indexOf(clean);
  if (idx !== -1 && clean.length > 0) {
    return {
      quote: `“${source.slice(idx, idx + clean.length)}”`,
      quoteStart: idx,
      quoteEnd: idx + clean.length,
      quoteVerified: true,
    };
  }
  return {
    quote: `“${clean}”`,
    quoteStart: -1,
    quoteEnd: -1,
    quoteVerified: false,
  };
}

export function validateRequestInput(v: string): string {
  const t = v.trim();
  if (!t) return 'Paste a request first.';
  if (v.length > MAX_REQUEST_CHARS) {
    return `This request is over the ${MAX_REQUEST_CHARS.toLocaleString()} character limit.`;
  }
  if (t.split(/\s+/).length < 5) {
    return 'Add a little more detail. A request needs at least 5 words.';
  }
  return '';
}

function classifyConfirmedLabel(text: string): { label: string; kind: AnalysisItem['kind'] } {
  if (BUDGET_RE.test(text)) return { label: 'Budget: ', kind: 'budget' };
  if (REVISION_RE.test(text)) return { label: 'Revisions: ', kind: 'revision' };
  if (TIMELINE_RE.test(text)) return { label: 'Timeline: ', kind: 'timeline' };
  if (/\bsource code\b|\bsource files?\b|\bhandover\b/i.test(text)) return { label: 'Handover: ', kind: 'handover' };
  if (ASSET_RE.test(text)) return { label: 'Responsibility: ', kind: 'asset' };
  if (FEATURE_RE.test(text) && !/\b(?:website|e-commerce|admin dashboard)\b/i.test(text)) {
    return { label: 'Feature: ', kind: 'feature' };
  }
  if (CONCRETE_RE.test(text)) return { label: 'Deliverable: ', kind: 'deliverable' };
  return { label: 'Requirement: ', kind: 'requirement' };
}

function findCategoryForSegment(text: string): string | undefined {
  for (const t of PLANNING_TOPICS) {
    if (t.re.test(text)) return t.topic;
  }
  return undefined;
}

export function analyseRequest(src: string): BriefData {
  const items: AnalysisItem[] = [];
  const checklist: ChecklistItem[] = [];
  const questions: ClientQuestion[] = [];
  const segments = segmentRequest(src);
  const seen = new Set<string>();

  let c = 0;
  let u = 0;
  let m = 0;

  const addItem = (
    status: AnalysisItem['status'],
    text: string,
    rawQuote: string | null,
    extra: Partial<AnalysisItem> = {}
  ): AnalysisItem => {
    const prefix = status === 'confirmed' ? 'C' : status === 'unclear' ? 'U' : 'M';
    const num = status === 'confirmed' ? ++c : status === 'unclear' ? ++u : ++m;
    const id = `${prefix}-${pad(num)}`;
    const verified = rawQuote ? verifyExactQuote(src, rawQuote) : null;
    const item: AnalysisItem = {
      id,
      status,
      text,
      ...(verified
        ? {
            quote: verified.quote,
            quoteStart: verified.quoteStart,
            quoteEnd: verified.quoteEnd,
            quoteVerified: verified.quoteVerified,
          }
        : {}),
      ...extra,
    };
    items.push(item);
    if (status === 'confirmed') {
      checklist.push({ id: `chk-${id}`, text, ref: id, done: false });
    }
    return item;
  };

  // 1. Sentence/clause-level requirement extraction
  for (const seg of segments) {
    const clean = seg.text;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    // Keep meta-proposal lines (e.g. "Please share the estimated timeline...") separate from scope requirements
    if (META_REQUEST_RE.test(clean)) {
      addItem('confirmed', `Proposal deliverable: ${clean}`, clean, {
        sourceIndex: seg.index,
        confidence: 'explicit',
        kind: 'deliverable',
        category: 'Pages and scope',
      });
      continue;
    }

    const hasNeg = NEGATION_RE.test(clean);
    const hasCond = CONDITIONAL_RE.test(clean);
    const hasOpt = OPTIONAL_RE.test(clean);

    const hasConcrete = CONCRETE_RE.test(clean);
    const hasFeature = FEATURE_RE.test(clean);
    const hasTimeline = TIMELINE_RE.test(clean);
    const hasBudget = BUDGET_RE.test(clean);
    const hasRevision = REVISION_RE.test(clean);
    const hasAsset = ASSET_RE.test(clean);
    const hasSpecific = SPECIFIC_RE.test(clean);

    const category = findCategoryForSegment(clean);
    const isActionable =
      hasConcrete ||
      hasFeature ||
      hasTimeline ||
      hasBudget ||
      hasRevision ||
      hasAsset ||
      hasSpecific ||
      Boolean(category && (hasNeg || hasCond || hasOpt));
    if (!isActionable) continue;

    // Negated or conditional or optional instructions must NOT be marked confirmed
    if (hasNeg) {
      const isProhibition = /\b(?:do not|don't|never|exclude|excluding|cannot|can't|avoid|without)\b/i.test(clean);
      const isUnresolvedGap = /\b(?:have not|has not|haven't|hasn't|not yet|undecided|tbd)\b/i.test(clean);
      const label = isProhibition ? 'Restriction / do not build: ' : isUnresolvedGap ? 'Pending / not yet done: ' : 'Negated constraint: ';
      const reason = isProhibition
        ? 'Explicit restriction or gated instruction; confirm what should happen instead at launch.'
        : isUnresolvedGap
          ? 'This item is explicitly marked incomplete or undecided and needs resolution before launch.'
          : 'This statement contains a negation and needs clarification before committing to scope.';
      addItem('unclear', label + clean, clean, {
        reason,
        sourceIndex: seg.index,
        confidence: 'qualified',
        kind: 'restriction',
        priority: 'P1',
        category,
      });
    } else if (hasCond) {
      addItem('unclear', `Conditional instruction: ${clean}`, clean, {
        reason: 'This requirement depends on a condition, cost check or approval gate that must be resolved.',
        sourceIndex: seg.index,
        confidence: 'qualified',
        kind: 'conditional',
        priority: 'P2',
        category,
      });
    } else if (hasOpt) {
      addItem('unclear', `Optional / future item: ${clean}`, clean, {
        reason: 'Phrased as a future possibility or preference rather than a confirmed launch requirement.',
        sourceIndex: seg.index,
        confidence: 'qualified',
        kind: 'optional',
        priority: 'P3',
        category,
      });
    } else {
      const { label, kind } = classifyConfirmedLabel(clean);
      addItem('confirmed', label + clean, clean, {
        sourceIndex: seg.index,
        confidence: 'explicit',
        kind,
        category,
      });
    }
  }

  // 2. Vague-language detection (deduplicated per term, verified exact quote)
  const seenVague = new Set<string>();
  for (const def of VAGUE_TERMS) {
    const escaped = def.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'i');
    const matchSeg = segments.find((s) => re.test(s.text));
    if (!matchSeg) continue;
    const matchedWord = matchSeg.text.match(re)?.[0] || def.term;
    const lowerWord = matchedWord.toLowerCase();
    // Skip duplicate nested terms (e.g. don't emit "premium" if "premium-looking" already matched on same sentence)
    if (seenVague.has(lowerWord)) continue;
    if (lowerWord === 'premium' && seenVague.has('premium-looking')) continue;
    seenVague.add(lowerWord);

    addItem('unclear', `The term “${matchedWord}” is vague`, matchSeg.text, {
      reason: `“${matchedWord}” ${def.why}`,
      sourceIndex: matchSeg.index,
      confidence: 'explicit',
      kind: 'vague',
      priority: 'P2',
      category: findCategoryForSegment(matchSeg.text),
    });
  }

  // 3. Validate all 14 project-planning categories with exact matched evidence
  const coverage: CategoryCoverage[] = [];

  for (const t of PLANNING_TOPICS) {
    // Filter out meta-proposal sentence when checking budget/timeline coverage so "share the total development cost" doesn't fake budget coverage
    const matchingSegs = segments.filter((s) => t.re.test(s.text) && !META_REQUEST_RE.test(s.text));
    const matchedQuotes = matchingSegs.slice(0, 3).map((s) => s.text);

    let state: CategoryState = 'missing';
    let detail = t.whyMissing;
    let questionText = t.qMissing;

    if (matchingSegs.length === 0) {
      state = 'missing';
    } else {
      const hasAffirmative = matchingSegs.some(
        (s) => !NEGATION_RE.test(s.text) && !CONDITIONAL_RE.test(s.text) && !OPTIONAL_RE.test(s.text)
      );
      const hasQualified = matchingSegs.some(
        (s) => NEGATION_RE.test(s.text) || CONDITIONAL_RE.test(s.text) || OPTIONAL_RE.test(s.text)
      );
      const lacksSubDetail = t.partialRe ? !matchingSegs.some((s) => t.partialRe!.test(s.text)) : false;

      if (t.id === 'budget-payment') {
        // Explicit numeric budget/cost statement counts as at least partial, never falsely missing!
        const hasConcreteAmount = matchingSegs.some((s) => /[₹$€£]\s?[\d,]+|\b\d{3,}\b/.test(s.text) && !/do not integrate/i.test(s.text));
        if (hasConcreteAmount && !lacksSubDetail) {
          state = 'covered';
          detail = 'Budget and payment schedule terms are stated.';
        } else if (hasConcreteAmount) {
          state = 'partial';
          detail = t.whyPartial;
          questionText = t.qPartial;
        } else if (!hasAffirmative && hasQualified) {
          state = 'missing';
          detail = 'Budget or payment cost terms are deferred or undecided.';
        } else {
          state = 'partial';
          detail = t.whyPartial;
          questionText = t.qPartial;
        }
      } else if (t.id === 'hosting-domain') {
        const hasDomain = matchingSegs.some((s) => /\bdomain\b/i.test(s.text) && !NEGATION_RE.test(s.text));
        const missingHosting = matchingSegs.some((s) => /\bhosting\b/i.test(s.text) && NEGATION_RE.test(s.text));
        if (hasDomain && missingHosting) {
          state = 'partial';
          detail = 'Domain ownership is confirmed, but hosting is not yet purchased or decided.';
          questionText = t.qPartial;
        } else if (hasAffirmative && !hasQualified) {
          state = 'covered';
          detail = 'Domain, hosting and deployment details are explicitly stated.';
        } else {
          state = 'partial';
          detail = t.whyPartial;
          questionText = t.qPartial;
        }
      } else if (t.id === 'integrations') {
        const allDeferred = matchingSegs.every((s) => NEGATION_RE.test(s.text) || CONDITIONAL_RE.test(s.text) || OPTIONAL_RE.test(s.text));
        if (allDeferred) {
          state = 'partial';
          detail = t.whyPartial;
          questionText = t.qPartial;
        } else {
          state = 'covered';
          detail = 'Third-party integrations are explicitly identified.';
        }
      } else if (hasAffirmative && !hasQualified && !lacksSubDetail) {
        state = 'covered';
        detail = `Explicitly addressed (${matchingSegs.length} source ${matchingSegs.length === 1 ? 'statement' : 'statements'}).`;
      } else {
        state = 'partial';
        detail = t.whyPartial;
        questionText = t.qPartial;
      }
    }

    coverage.push({
      id: t.id,
      topic: t.topic,
      priority: t.p,
      state,
      detail,
      matchedQuotes,
      ...(state !== 'covered' ? { question: questionText } : {}),
    });

    if (state === 'missing') {
      const it = addItem('missing', t.topic, null, {
        reason: t.whyMissing,
        priority: t.p,
        category: t.topic,
        kind: 'missing',
        confidence: 'inferred',
      });
      questions.push({
        id: `q-${it.id}`,
        priority: t.p,
        text: t.qMissing,
        resolves: it.id,
        category: t.topic,
      });
    } else if (state === 'partial') {
      // Partial categories generate a prioritized clarification question without pretending the topic was never mentioned!
      const relatedItem = items.find(
        (it) => it.category === t.topic && it.status === 'unclear'
      );
      questions.push({
        id: `q-${t.id}`,
        priority: t.p,
        text: questionText,
        resolves: relatedItem ? relatedItem.id : t.topic,
        category: t.topic,
      });
    }
  }

  // Deduplicate and rank client questions by priority (P1 -> P2 -> P3)
  const seenQ = new Set<string>();
  const rank: Record<Priority, number> = { P1: 0, P2: 1, P3: 2 };
  const dedupedQuestions = questions
    .filter((q) => {
      const k = q.text.trim().toLowerCase();
      if (seenQ.has(k)) return false;
      seenQ.add(k);
      return true;
    })
    .sort((a, b) => rank[a.priority] - rank[b.priority]);

  return {
    source: src,
    items,
    checklist,
    questions: dedupedQuestions,
    coverage,
  };
}
