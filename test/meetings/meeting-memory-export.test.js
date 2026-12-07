const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { createMeetingStore } = require('../../src/meetings/meetings');
const { createMeetingMemory } = require('../../src/meetings/meeting-memory');

const NOTES = 'Meeting Summary:\nAgreed to ship on Friday.\n\nKey Points:\n- Testing starts Thursday\n';

test('calls the optional export hook after generated meeting notes are stored', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'onscreenly-meeting-export-'));
  const store = createMeetingStore({ file: path.join(dir, 'meetings.json') });
  let exported = null;
  const memory = createMeetingMemory({
    store,
    minTurnsForNotes: 2,
    llmFactory: () => ({ ready: true, stream: async () => NOTES }),
    onNotesWritten: async (meeting) => {
      exported = meeting;
    },
    now: () => 1000
  });
  memory.onTurn({ channel: 'them', text: 'We should ship on Friday.', ts: 1001 });
  memory.onTurn({ channel: 'you', text: 'I will prepare it.', ts: 1002 });
  const notes = await memory.refreshNotes();
  assert.ok(notes);
  assert.equal(exported.id, memory.current.id);
  assert.equal(exported.summary, 'Agreed to ship on Friday.');
});

test('an export-hook failure does not turn a successful notes generation into a failure', async () => {
  const store = createMeetingStore({});
  const memory = createMeetingMemory({
    store,
    minTurnsForNotes: 1,
    llmFactory: () => ({ ready: true, stream: async () => NOTES }),
    onNotesWritten: async () => { throw new Error('folder unavailable'); },
    now: () => 1000,
    log: () => {}
  });
  memory.onTurn({ channel: 'them', text: 'A useful transcript turn.', ts: 1001 });
  const notes = await memory.refreshNotes();
  assert.ok(notes);
  assert.ok(memory.current.summary);
});
