// Settings › API keys › Your data: meeting retention, history export and Markdown auto-save.
import { $, onscreenly } from './core.js';

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function setExportStatus(message) {
  const status = $('#meeting-export-status');
  if (status) status.textContent = message;
}

function render(info) {
  if (!info) return;
  $('#meeting-keep').value = String(info.keep);
  const note = $('#meeting-history-note');
  const tooLarge = info.state === 'too-large';
  note.classList.toggle('warn', tooLarge);
  if (tooLarge) {
    note.textContent = `Your history (${formatSize(info.bytes)}) is too large to load, so new meetings aren’t saved. Archive it to start a new one; the file is kept, not deleted.`;
  } else if (info.keep === 0) {
    note.textContent = info.count
      ? `New meetings aren’t saved. ${info.count} earlier ${info.count === 1 ? 'meeting is' : 'meetings are'} still on this computer.`
      : 'New meetings aren’t saved.';
  } else if (!info.count) {
    note.textContent = 'No meetings saved yet. Transcripts and notes stay on this computer.';
  } else {
    note.textContent = `${info.count} ${info.count === 1 ? 'meeting' : 'meetings'} · ${formatSize(info.bytes)} on this computer.`;
  }
  $('#meeting-archive').classList.toggle('hidden', !tooLarge);
  $('#meeting-delete').disabled = !info.count && !tooLarge;
  $('#meeting-export-folder').textContent = info.exportFolder || 'No export folder selected.';
  $('#meeting-export-folder-clear').disabled = !info.exportFolder;
}

function renderMeetings(meetings) {
  const list = $('#meeting-export-list');
  list.replaceChildren();
  if (!meetings || !meetings.length) {
    const empty = document.createElement('p');
    empty.className = 's-help';
    empty.textContent = 'No saved meetings to export yet.';
    list.appendChild(empty);
    return;
  }
  for (const meeting of meetings) {
    const item = document.createElement('div');
    item.className = 's-card s-meeting-export-item';

    const title = document.createElement('p');
    title.className = 's-field-label';
    title.textContent = meeting.title;
    item.appendChild(title);

    const details = document.createElement('p');
    details.className = 's-help';
    const date = meeting.startedAt ? new Date(meeting.startedAt).toLocaleString() : 'Date unavailable';
    details.textContent = `${date} · ${meeting.turnCount} transcript turns${meeting.hasNotes ? ' · notes available' : ''}`;
    item.appendChild(details);

    const actions = document.createElement('div');
    actions.className = 'whisper-actions s-actions';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 's-action btn btn-secondary compact';
    copy.textContent = 'Copy';
    copy.dataset.action = 'copy';
    copy.addEventListener('click', async () => {
      try {
        await onscreenly.meetingsCopyMarkdown(meeting.id);
        setExportStatus(`Copied Markdown for “${meeting.title}”.`);
      } catch (_) {
        setExportStatus('Couldn’t copy this meeting. Refresh the list and try again.');
      }
    });
    actions.appendChild(copy);

    const save = document.createElement('button');
    save.type = 'button';
    save.className = 's-action btn btn-secondary compact';
    save.textContent = 'Save as Markdown…';
    save.dataset.action = 'save';
    save.addEventListener('click', async () => {
      try {
        const result = await onscreenly.meetingsSaveMarkdown(meeting.id);
        if (result && result.saved) setExportStatus(`Saved ${result.fileName}.`);
      } catch (error) {
        const message = error && error.message ? error.message : '';
        setExportStatus(message.includes('Obsidian vault')
          ? 'Choose a location outside your Obsidian vault. The vault remains read-only.'
          : 'Couldn’t save the Markdown file. Check the chosen location and try again.');
      }
    });
    actions.appendChild(save);
    item.appendChild(actions);
    list.appendChild(item);
  }
}

async function refresh() {
  try {
    const [info, meetings] = await Promise.all([onscreenly.meetingsInfo(), onscreenly.meetingsList()]);
    render(info);
    renderMeetings(meetings);
  } catch (_) {}
}

export function init() {
  $('#meeting-keep').addEventListener('change', async (e) => {
    const keep = Number(e.target.value);
    render(await onscreenly.meetingsSetRetention(keep).catch(() => null));
    refresh();
  });
  $('#meeting-delete').addEventListener('click', async () => {
    render(await onscreenly.meetingsDeleteHistory().catch(() => null));
    refresh();
  });
  $('#meeting-archive').addEventListener('click', async () => {
    const result = await onscreenly.meetingsArchiveOversized().catch(() => null);
    render(result);
    if (result && result.archived)
      $('#meeting-history-note').textContent = `Archived as ${result.archived}. New meetings are saved again.`;
    refresh();
  });
  $('#meeting-export-folder-pick').addEventListener('click', async () => {
    try {
      const result = await onscreenly.meetingsPickExportFolder();
      render(result);
      if (result && result.changed) setExportStatus('Automatic Markdown export is enabled for future meeting notes.');
    } catch (error) {
      setExportStatus(error && error.message && error.message.includes('Obsidian vault')
        ? 'Choose a separate folder outside your Obsidian vault. The vault remains read-only.'
        : 'Couldn’t select that export folder. Choose another folder.');
    }
  });
  $('#meeting-export-folder-clear').addEventListener('click', async () => {
    try {
      const result = await onscreenly.meetingsClearExportFolder();
      render(result);
      setExportStatus('Automatic Markdown export is disabled. Existing exported files are kept.');
    } catch (_) {
      setExportStatus('Couldn’t disable automatic export. Try again.');
    }
  });
}

export { refresh as refreshMeetingHistory };
