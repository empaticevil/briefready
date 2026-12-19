import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyseRequest,
  segmentRequest,
  validateRequestInput,
  verifyExactQuote,
  URBANWEAR_SAMPLE,
  PLANNING_TOPICS,
} from './analysis';
import {
  addItem,
  changeItemStatus,
  removeItem,
  reorderWithinStatus,
  updateItemText,
  updateItemPriority,
} from './briefOps';

test('validateRequestInput enforces empty, short, and 50,000-char limits', () => {
  assert.ok(validateRequestInput('   '));
  assert.ok(validateRequestInput('short brief here'));
  assert.equal(validateRequestInput('Build a modern e-commerce website quickly.'), '');
  assert.ok(validateRequestInput('word '.repeat(12000)));
});

test('segmentRequest ignores greetings, sign-offs, and email headers while handling bullets and abbreviations', () => {
  const email = `From: client@example.com
Subject: New Portal
Hello,

We need the following items:
- A dashboard with e.g. analytics and exports.
1. Login and role-based access (budget is $5,000.50).
2) Support WCAG 2.2 AA accessibility.

Thanks,
Alex`;
  const segs = segmentRequest(email);
  assert.ok(!segs.some((s) => /^From:/i.test(s.text)));
  assert.ok(!segs.some((s) => /^Subject:/i.test(s.text)));
  assert.ok(!segs.some((s) => /^Hello/i.test(s.text)));
  assert.ok(!segs.some((s) => /^Thanks/i.test(s.text)));
  assert.ok(segs.some((s) => s.text.includes('e.g. analytics')));
  assert.ok(segs.some((s) => s.text.includes('$5,000.50')));
  assert.ok(segs.some((s) => s.text.includes('WCAG 2.2')));
});

test('UrbanWear India brief verifies every quote literally and avoids false missing budget/features', () => {
  const brief = analyseRequest(URBANWEAR_SAMPLE);

  // Every quote must be an exact verified substring of the original source
  const quoted = brief.items.filter((i) => i.quote);
  assert.ok(quoted.length > 10);
  for (const item of quoted) {
    assert.equal(item.quoteVerified, true, `Quote not verified for ${item.id}: ${item.quote}`);
    const v = verifyExactQuote(URBANWEAR_SAMPLE, item.quote!);
    assert.equal(v.quoteVerified, true);
    assert.ok(v.quoteStart >= 0 && v.quoteEnd > v.quoteStart);
  }

  // Must validate ALL 14 planning categories
  assert.equal(brief.coverage?.length, 14);
  assert.equal(PLANNING_TOPICS.length, 14);

  // Budget ₹45,000 is explicitly stated -> NOT missing!
  const budgetCov = brief.coverage?.find((c) => c.id === 'budget-payment');
  assert.equal(budgetCov?.state, 'partial');
  assert.ok(!brief.items.some((i) => i.status === 'missing' && i.text === 'Budget and payment'));

  // Timeline 30 days & 2 rounds of revisions captured as confirmed
  assert.ok(brief.items.some((i) => i.status === 'confirmed' && i.text.includes('₹45,000')));
  assert.ok(brief.items.some((i) => i.status === 'confirmed' && i.text.includes('two rounds of revisions')));
  assert.ok(brief.items.some((i) => i.status === 'confirmed' && i.text.includes('complete source code')));

  // Core features NOT falsely marked missing due to "Do not integrate payment gateway"
  const featuresCov = brief.coverage?.find((c) => c.id === 'core-features');
  assert.notEqual(featuresCov?.state, 'missing');
  assert.ok(!brief.items.some((i) => i.status === 'missing' && i.text === 'Core features'));

  // Mixed clause: domain owned (confirmed) vs hosting not purchased (unclear/pending)
  assert.ok(brief.items.some((i) => i.status === 'confirmed' && i.text.includes('already own a domain name')));
  assert.ok(brief.items.some((i) => i.status === 'unclear' && i.text.includes('have not purchased hosting')));

  // Conditional Kannada & restricted payment gateway must be unclear, never confirmed
  assert.ok(brief.items.some((i) => i.status === 'unclear' && i.text.includes('Kannada language support')));
  assert.ok(!brief.items.some((i) => i.status === 'confirmed' && i.text.includes('Kannada language support')));
  assert.ok(brief.items.some((i) => i.status === 'unclear' && i.text.includes('Do not integrate any payment gateway')));
  assert.ok(!brief.items.some((i) => i.status === 'confirmed' && i.text.includes('Do not integrate any payment gateway')));

  // Accessibility is genuinely missing
  const a11y = brief.coverage?.find((c) => c.id === 'accessibility');
  assert.equal(a11y?.state, 'missing');

  // Questions are prioritized P1 before P2 before P3
  const rank = { P1: 0, P2: 1, P3: 2 };
  for (let i = 1; i < brief.questions.length; i++) {
    assert.ok(rank[brief.questions[i - 1].priority] <= rank[brief.questions[i].priority]);
  }
});

test('briefOps keeps checklist synchronized across edits, reordering, status changes, and deletions', () => {
  let brief = analyseRequest('Build a website with login and search. Budget is $4000. Deliver within 14 days.');
  const confirmed = brief.items.filter((i) => i.status === 'confirmed');
  assert.ok(confirmed.length >= 2);
  assert.equal(brief.checklist.length, confirmed.length);

  // Edit text syncs checklist
  const firstId = confirmed[0].id;
  brief = updateItemText(brief, firstId, 'Updated deliverable');
  assert.equal(brief.checklist.find((c) => c.ref === firstId)?.text, 'Updated deliverable');

  // Reorder confirmed items syncs checklist order
  const secondId = confirmed[1].id;
  brief = reorderWithinStatus(brief, 'confirmed', firstId, secondId);
  assert.equal(brief.checklist[0].ref, secondId);
  assert.equal(brief.checklist[1].ref, firstId);

  // Adding confirmed item appends to checklist
  const added = addItem(brief, 'confirmed', 'Add analytics');
  brief = added.brief;
  assert.ok(brief.checklist.some((c) => c.ref === added.id && c.text === 'Add analytics'));

  // Changing status from confirmed -> unclear removes checklist entry
  brief = changeItemStatus(brief, added.id, 'unclear');
  assert.ok(!brief.checklist.some((c) => c.ref === added.id));

  // Changing priority syncs linked question
  const missingItem = brief.items.find((i) => i.status === 'missing');
  if (missingItem) {
    brief = updateItemPriority(brief, missingItem.id, 'P1');
    const q = brief.questions.find((x) => x.resolves === missingItem.id);
    if (q) assert.equal(q.priority, 'P1');
  }

  // Removing item removes linked checklist/question
  brief = removeItem(brief, firstId);
  assert.ok(!brief.items.some((i) => i.id === firstId));
  assert.ok(!brief.checklist.some((c) => c.ref === firstId));
});
