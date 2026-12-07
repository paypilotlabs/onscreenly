// @ts-check
// Pure Markdown formatting for saved meeting records. No Electron or filesystem access.

function oneLine(value, fallback) {
  const text = typeof value === 'string' ? value.replace(/[\r\n]+/g, ' ').trim() : '';
  return text || fallback;
}

function dateLabel(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function timeLabel(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(11, 19) + ' UTC';
}

function asItems(value) {
  const values = Array.isArray(value) ? value : value == null || value === '' ? [] : [value];
  return values
    .map((item) => {
      const raw = typeof item === 'string' ? item : item && typeof item.text === 'string' ? item.text : '';
      return raw.trim();
    })
    .filter(Boolean);
}

function renderList(title, value, checkbox = false) {
  const items = asItems(value);
  if (!items.length) return '';
  const marker = checkbox ? '- [ ] ' : '- ';
  const lines = items.map((item) => marker + item.replace(/\r\n?/g, '\n').replace(/\n/g, '\n  '));
  return `## ${title}\n\n${lines.join('\n')}\n`;
}

function renderTranscript(transcript) {
  if (!Array.isArray(transcript) || transcript.length === 0) {
    return '## Transcript\n\n_No transcript recorded._\n';
  }
  const turns = transcript
    .filter((turn) => turn && typeof turn.text === 'string' && turn.text.trim())
    .map((turn) => {
      const speaker = turn.channel === 'them' ? 'Them' : turn.channel === 'you' ? 'You' : 'Speaker';
      const time = timeLabel(turn.ts);
      const heading = time ? `**${speaker}** · ${time}` : `**${speaker}**`;
      const quoted = turn.text
        .trim()
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');
      return `${heading}\n\n${quoted}`;
    });
  return `## Transcript\n\n${turns.length ? turns.join('\n\n') : '_No transcript recorded._'}\n`;
}

/**
 * Convert a persisted meeting record to portable Markdown.
 * Supports the legacy string and current array shapes for `followUp`.
 * @param {any} meeting
 */
function formatMeetingMarkdown(meeting) {
  const record = meeting && typeof meeting === 'object' && !Array.isArray(meeting) ? meeting : {};
  const title = oneLine(record.title, 'Untitled meeting');
  const sections = [`# ${title}`, ''];
  const date = dateLabel(record.startedAt);
  if (date) sections.push(`**Date:** ${date}`, '');
  if (typeof record.endedAt === 'number' && typeof record.startedAt === 'number' && record.endedAt >= record.startedAt) {
    const durationSeconds = Math.round((record.endedAt - record.startedAt) / 1000);
    const minutes = Math.floor(durationSeconds / 60);
    const seconds = durationSeconds % 60;
    sections.push(`**Duration:** ${minutes}m ${seconds}s`, '');
  }

  const summary = typeof record.summary === 'string' ? record.summary.trim() : '';
  if (summary) sections.push('## Summary', '', summary.replace(/\r\n?/g, '\n'), '');
  for (const section of [
    renderList('Key Points', record.keyPoints),
    renderList('Decisions', record.decisions),
    renderList('Action Items', record.actionItems, true),
    renderList('Follow-Up', record.followUp)
  ]) {
    if (section) sections.push(section.trimEnd(), '');
  }
  sections.push(renderTranscript(record.transcript).trimEnd(), '');
  return sections.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

/** Stable per-meeting filename: updates overwrite the same export, never create duplicates. */
function meetingMarkdownFilename(meeting) {
  const id = meeting && typeof meeting.id === 'string' ? meeting.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) : '';
  const day = dateLabel(meeting && meeting.startedAt) || 'undated';
  return `meeting-${day}-${id || 'unknown'}.md`;
}

module.exports = { formatMeetingMarkdown, meetingMarkdownFilename };
