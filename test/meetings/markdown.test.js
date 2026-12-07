const test = require('node:test');
const assert = require('node:assert/strict');
const { formatMeetingMarkdown, meetingMarkdownFilename } = require('../../src/meetings/markdown');

const meeting = {
  id: 'abc12345-0000',
  title: 'Client kickoff',
  startedAt: Date.UTC(2026, 11, 8, 10, 0, 0),
  endedAt: Date.UTC(2026, 11, 8, 10, 30, 5),
  summary: 'The team agreed to launch the API on Friday.',
  keyPoints: ['API work is underway', 'Testing starts Thursday'],
  decisions: ['Release date confirmed for Friday'],
  actionItems: ['Prepare release notes', 'Send the deployment checklist'],
  followUp: ['Confirm deployment readiness'],
  transcript: [
    { channel: 'them', text: 'We need the API on Friday.\nPlease confirm.', ts: Date.UTC(2026, 11, 8, 10, 0, 12) },
    { channel: 'you', text: 'I will prepare the release notes.', ts: Date.UTC(2026, 11, 8, 10, 0, 30) }
  ]
};

test('formats all meeting notes and transcript sections as Markdown', () => {
  const markdown = formatMeetingMarkdown(meeting);
  for (const heading of ['# Client kickoff', '## Summary', '## Key Points', '## Decisions', '## Action Items', '## Follow-Up', '## Transcript']) {
    assert.ok(markdown.includes(heading), `missing ${heading}`);
  }
  assert.match(markdown, /\*\*Date:\*\* 2026-12-08/);
  assert.match(markdown, /- \[ \] Prepare release notes/);
  assert.match(markdown, /\*\*Them\*\* · 10:00:12 UTC/);
  assert.match(markdown, /> We need the API on Friday\.\n> Please confirm\./);
  assert.match(markdown, /\*\*You\*\*/);
});

test('supports legacy string follow-up values', () => {
  const markdown = formatMeetingMarkdown({ ...meeting, followUp: 'Call the customer tomorrow.' });
  assert.match(markdown, /## Follow-Up\n\n- Call the customer tomorrow\./);
});

test('omits empty note sections and handles missing fields', () => {
  const markdown = formatMeetingMarkdown({ title: 'Quick call', transcript: [] });
  assert.match(markdown, /^# Quick call/m);
  assert.match(markdown, /## Transcript\n\n_No transcript recorded\./);
  assert.ok(!markdown.includes('## Summary'));
  assert.ok(!markdown.includes('## Action Items'));
});

test('keeps a title on one heading line and normalizes multiline note text', () => {
  const markdown = formatMeetingMarkdown({
    title: 'Planning\n# injected heading',
    summary: 'First line\r\nSecond line',
    actionItems: ['First task\nwith details']
  });
  assert.match(markdown, /^# Planning # injected heading$/m);
  assert.match(markdown, /First line\nSecond line/);
  assert.match(markdown, /- \[ \] First task\n {2}with details/);
});

test('uses a stable Markdown filename for the same meeting', () => {
  assert.equal(meetingMarkdownFilename(meeting), 'meeting-2026-12-08-abc12345-0000.md');
  assert.equal(meetingMarkdownFilename({ id: '../../bad/name', startedAt: 0 }), 'meeting-1970-01-01-badname.md');
});
