// Meeting history controls behind Settings › API keys › Your data.
// Meeting exports are handled in MAIN so the sandboxed renderer never receives filesystem access.
const fs = require('fs');
const path = require('path');
const { app, clipboard, dialog } = require('electron');
const { handle } = require('./ipc-guard');
const store = require('../../src/storage/store');
const { session } = require('./session');
const { getWin } = require('./window');
const { formatMeetingMarkdown, meetingMarkdownFilename } = require('../../src/meetings/markdown');
const { assertOutsideVault } = require('../../src/meetings/export-path');

const KEEP_CHOICES = [0, 10, 25, 50, 100];
const DEFAULT_KEEP = 50;

/** How many meetings to keep; 0 means meeting history is not saved. */
function meetingHistoryKeep(settings) {
  const keep = settings && settings.meetingHistory && settings.meetingHistory.keep;
  return KEEP_CHOICES.includes(keep) ? keep : DEFAULT_KEEP;
}

function meetingSettings() {
  const settings = store.getSettings();
  return settings && settings.meetingHistory ? settings.meetingHistory : {};
}

function vaultPath() {
  const settings = store.getSettings();
  return settings && settings.knowledge && typeof settings.knowledge.vaultPath === 'string'
    ? settings.knowledge.vaultPath
    : '';
}

function info() {
  const base = session.meetingStore
    ? session.meetingStore.info()
    : { count: 0, bytes: 0, state: 'ok', writable: false };
  return {
    ...base,
    keep: meetingHistoryKeep(store.getSettings()),
    choices: KEEP_CHOICES,
    exportFolder: typeof meetingSettings().exportFolder === 'string' ? meetingSettings().exportFolder : ''
  };
}

function listMeetings() {
  if (!session.meetingStore) return [];
  return session.meetingStore
    .all()
    .slice()
    .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0))
    .map((meeting) => ({
      id: meeting.id,
      title: typeof meeting.title === 'string' && meeting.title.trim() ? meeting.title : 'Untitled meeting',
      startedAt: meeting.startedAt || 0,
      endedAt: meeting.endedAt || null,
      turnCount: Array.isArray(meeting.transcript) ? meeting.transcript.length : 0,
      hasNotes: Boolean(meeting.summary)
    }));
}

function getMeeting(id) {
  if (typeof id !== 'string' || !id || id.length > 128) throw new Error('Refused: invalid meeting id');
  const meeting = session.meetingStore && session.meetingStore.get(id);
  if (!meeting) throw new Error('Meeting not found. Refresh meeting history and try again.');
  return meeting;
}

async function confirm(message, detail, action) {
  const { response } = await dialog.showMessageBox(getWin(), {
    type: 'warning',
    buttons: ['Cancel', action],
    defaultId: 0,
    cancelId: 0,
    message,
    detail
  });
  return response === 1;
}

const plural = (n) => `${n} meeting${n === 1 ? '' : 's'}`;

function markdownSavePath(filePath) {
  const extension = path.extname(filePath);
  if (extension.toLowerCase() === '.md') return filePath;
  return path.join(path.dirname(filePath), `${path.basename(filePath, extension)}.md`);
}

async function saveMeetingMarkdownToAutoFolder(meeting) {
  const folder = meetingSettings().exportFolder;
  if (!folder) return { saved: false, reason: 'not-configured' };
  assertOutsideVault(folder, vaultPath());
  const stat = await fs.promises.stat(folder);
  if (!stat.isDirectory()) throw new Error('The meeting export location is not a folder. Choose another folder in Settings.');
  const filePath = path.join(folder, meetingMarkdownFilename(meeting));
  assertOutsideVault(filePath, vaultPath());
  await fs.promises.writeFile(filePath, formatMeetingMarkdown(meeting), { encoding: 'utf8', mode: 0o600 });
  return { saved: true, fileName: path.basename(filePath) };
}

async function pickExportFolder() {
  const result = await dialog.showOpenDialog(getWin(), {
    title: 'Choose a separate folder for meeting Markdown exports',
    properties: ['openDirectory']
  });
  if (result.canceled || !result.filePaths.length) return { ...info(), changed: false };
  const folder = path.resolve(result.filePaths[0]);
  assertOutsideVault(folder, vaultPath());
  const stat = await fs.promises.stat(folder);
  if (!stat.isDirectory()) throw new Error('Choose a folder for meeting exports.');
  store.setSettings({ meetingHistory: { exportFolder: folder } });
  return { ...info(), changed: true };
}

function registerMeetingHistoryIpc() {
  handle('meetings:info', () => info());
  handle('meetings:list', () => listMeetings());

  handle('meetings:copy-markdown', async (_e, id) => {
    const meeting = getMeeting(id);
    await clipboard.writeText(formatMeetingMarkdown(meeting));
    return { copied: true };
  });

  handle('meetings:save-markdown', async (_e, id) => {
    const meeting = getMeeting(id);
    const suggested = path.join(app.getPath('documents'), meetingMarkdownFilename(meeting));
    const result = await dialog.showSaveDialog(getWin(), {
      title: 'Save meeting as Markdown',
      defaultPath: suggested,
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    });
    if (result.canceled || !result.filePath) return { saved: false, canceled: true };
    const filePath = markdownSavePath(result.filePath);
    assertOutsideVault(filePath, vaultPath());
    await fs.promises.writeFile(filePath, formatMeetingMarkdown(meeting), { encoding: 'utf8', mode: 0o600 });
    return { saved: true, fileName: path.basename(filePath) };
  });

  handle('meetings:pick-export-folder', () => pickExportFolder());
  handle('meetings:clear-export-folder', () => {
    store.setSettings({ meetingHistory: { exportFolder: '' } });
    return { ...info(), changed: true };
  });

  handle('meetings:set-retention', async (_e, keep) => {
    if (!KEEP_CHOICES.includes(keep)) throw new Error('Refused: unknown retention choice');
    const meetingStore = session.meetingStore;
    const count = meetingStore ? meetingStore.info().count : 0;
    const removed = keep > 0 ? Math.max(0, count - keep) : 0;
    if (
      removed &&
      !(await confirm(
        `Keep only the ${keep} most recent meetings?`,
        `The ${plural(removed)} before them will be deleted from this computer, with their transcripts and notes. This cannot be undone.`,
        `Delete ${plural(removed)}`
      ))
    ) {
      return { ...info(), changed: false };
    }
    store.setSettings({ meetingHistory: { keep } });
    if (removed && meetingStore) meetingStore.prune(keep);
    return { ...info(), changed: true };
  });

  handle('meetings:delete-history', async () => {
    const count = session.meetingStore ? session.meetingStore.info().count : 0;
    const ok = await confirm(
      'Delete your meeting history?',
      `This deletes ${plural(count)} from this computer, with their transcripts and notes. Your settings, API keys and résumé are kept. Previously exported Markdown files are not deleted. This cannot be undone.`,
      'Delete meeting history'
    );
    if (!ok) return { ...info(), deleted: false };
    if (session.meetingMemory) session.meetingMemory.clearHistory();
    return { ...info(), deleted: true };
  });

  handle('meetings:archive-oversized', () => {
    const archived = session.meetingStore ? session.meetingStore.archiveOversized() : null;
    return { ...info(), archived: archived ? path.basename(archived) : null };
  });
}

module.exports = {
  meetingHistoryKeep,
  registerMeetingHistoryIpc,
  saveMeetingMarkdownToAutoFolder,
  KEEP_CHOICES
};
