import { acceptanceResults } from './postcode.js';

export const PEOPLE = { maya: { name: 'Maya Chen', role: 'Product owner' }, alex: { name: 'Alex Reed', role: 'Engineer' } };
export const BOTS = { 'pm-codex': { owner: 'maya', role: 'Product operations' }, 'engineer-claude': { owner: 'alex', role: 'Checkout engineer' } };
export const STEPS = [
  { action: 'ticket', actor: 'maya', bot: 'pm-codex', stage: 'new', next: 'ticket', label: 'Post support ticket', text: '@pm-codex Ticket #1042: UK SW1A 1AA and Canadian K1A 0B1 fail checkout. US ZIPs work. Summarise; do not choose countries.' },
  { action: 'diagnose', actor: 'alex', bot: 'engineer-claude', stage: 'ticket', next: 'diagnosed', label: 'Request diagnosis', text: '@engineer-claude Find the cause. Do not change code yet.' },
  { action: 'decide', actor: 'maya', stage: 'diagnosed', next: 'decided', label: 'Decide country scope', text: 'My product decision: accept US, UK and Canadian formats. Keep invalid inputs rejected.' },
  { action: 'spec', actor: 'maya', bot: 'pm-codex', stage: 'decided', next: 'specified', label: 'Write the spec', text: '@pm-codex Turn my country decision into acceptance criteria.' },
  { action: 'implement', actor: 'alex', bot: 'engineer-claude', stage: 'specified', next: 'implemented', label: 'Request implementation', text: '@engineer-claude Implement the approved scope and run the acceptance checks.' },
  { action: 'review', actor: 'maya', bot: 'pm-codex', stage: 'implemented', next: 'reviewed', label: 'Review the report', text: '@pm-codex Check the implementation report against our spec.' },
  { action: 'signoff', actor: 'alex', stage: 'reviewed', next: 'signedoff', label: 'Give human sign-off', text: 'I reviewed the code and test results. I sign off on this local example.' },
];

export function newRoom() { return { stage: 'new', revision: 0, scope: [], tests: [], messages: [] }; }

export function addressedTo(event, bot, messages) {
  if (!PEOPLE[event.actor] || typeof event.text !== 'string') return false;
  const mentions = Array.from(event.text.matchAll(/(?:^|[^a-zA-Z0-9_-])@([a-z][a-z0-9-]*)(?![a-zA-Z0-9_-])/g), m => m[1]);
  const reply = event.replyTo && messages.find(m => m.id === event.replyTo);
  return mentions.includes(bot) || reply?.actor === bot;
}

export function applyEvent(current, event) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) throw new Error('Supply a room event.');
  const step = STEPS.find(s => s.action === event.action);
  if (!step) throw new Error('Unknown action.');
  if (!PEOPLE[event.actor] || event.actor !== step.actor) throw new Error('This action belongs to the designated human owner.');
  if (event.revision !== current.revision) throw new Error('Room changed. Refresh before acting.');
  if (step.stage !== current.stage) throw new Error(`Complete the current step before ${event.action}.`);
  if (typeof event.text !== 'string' || event.text.trim().length === 0 || event.text.length > 4000) throw new Error('Write a message of 1–4000 characters.');
  if (event.replyTo && !current.messages.some(m => m.id === event.replyTo)) throw new Error('Reply target does not exist in this room.');
  if (step.bot && !addressedTo(event, step.bot, current.messages)) throw new Error(`Mention @${step.bot} or reply to that bot to wake it.`);
  const room = structuredClone(current);
  if (step.action === 'decide') {
    if (!Array.isArray(event.countries) || event.countries.length !== 3 || new Set(event.countries).size !== 3 ||
        !['US', 'GB', 'CA'].every(c => event.countries.includes(c))) throw new Error('This exercise requires an explicit US, GB and CA decision.');
    room.scope = [...event.countries];
  }
  if (['spec', 'implement', 'review', 'signoff'].includes(step.action) &&
      (room.scope.length !== 3 || !['US', 'GB', 'CA'].every(c => room.scope.includes(c)))) throw new Error('A human must approve the country scope first.');
  const add = (actor, text) => room.messages.push({ id: `m${room.messages.length + 1}`, actor, text });
  add(event.actor, event.text.trim());
  if (step.action === 'ticket') add('pm-codex', 'Ticket #1042: UK and Canadian buyers cannot check out; US buyers can. Cause is unconfirmed. @engineer-claude should inspect the validator when Alex requests it. Country scope remains a human decision.');
  if (step.action === 'diagnose') add('engineer-claude', 'The original validator in src/postcode.js, legacyValid(), matches only five digits or ZIP+4. Letters and spaces fail. Diagnosis only: no code changed. Which countries should checkout support?');
  if (step.action === 'spec') add('pm-codex', 'Approved scope: US ZIP/ZIP+4, UK and Canadian formats. Trim outer whitespace, accept lowercase and repeated space at the outward/inward boundary, reject invalid values, preserve US behavior, and show the clear three-country error. Add acceptance tests.');
  if (step.action === 'implement') {
    room.tests = acceptanceResults();
    if (!room.tests.every(t => t.passed)) throw new Error('Acceptance checks failed; implementation cannot advance.');
    add('engineer-claude', `The fixed implementation in src/postcode.js is enabled in this exercise. ${room.tests.length}/${room.tests.length} actual acceptance checks passed. No runtime edited source files; this is a deterministic demonstration.`);
  }
  if (step.action === 'review') {
    if (!room.tests.length || !room.tests.every(t => t.passed)) throw new Error('A passing implementation report is required.');
    add('pm-codex', 'The report covers the approved formats, normalization, invalid input and US regression checks. Ready for a human to review the code itself; this report check is not a diff review.');
  }
  room.stage = step.next;
  room.revision += 1;
  return room;
}

export function view(room) { return { ...room, people: PEOPLE, bots: BOTS, next: STEPS.find(s => s.stage === room.stage) ?? null }; }
