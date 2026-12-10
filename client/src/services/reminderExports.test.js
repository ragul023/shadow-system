import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReminderCalendarLinks, buildReminderIcs } from './reminderExports.js';

test('calendar export includes a display alarm and escapes ICS text', () => {
  const ics = buildReminderIcs({
    title: 'Review, notes',
    notes: 'First line\nSecond; line',
    start: new Date('2026-12-10T10:00:00.000Z'),
    alertMinutes: 15,
  });

  assert.match(ics, /TRIGGER:-PT15M/);
  assert.match(ics, /SUMMARY:Review\\, notes/);
  assert.match(ics, /DESCRIPTION:First line\\nSecond\\; line/);
  assert.match(ics, /DTSTART:20261210T100000Z/);
});

test('calendar links encode titles and use a 15-minute event window', () => {
  const links = buildReminderCalendarLinks({
    title: 'Hunter review & planning',
    notes: 'Prepare notes',
    start: new Date('2026-12-10T10:00:00.000Z'),
  });

  assert.match(links.google, /text=Hunter%20review%20%26%20planning/);
  assert.ok(links.google.includes('dates=20261210T100000Z/20261210T101500Z'));
  assert.match(links.outlook, /subject=Hunter%20review%20%26%20planning/);
});
