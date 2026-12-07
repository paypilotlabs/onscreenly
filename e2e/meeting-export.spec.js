// Copy and Save as Markdown for saved meetings. All fixtures use synthetic content.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, expect } = require('./fixtures');
const { openSettingsTab } = require('./helpers');

function profileWithMeetings(meetings) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'onscreenly-e2e-meeting-export-'));
  fs.writeFileSync(path.join(dir, 'onscreenly-data.json'), JSON.stringify({ onboarded: true }));
  fs.writeFileSync(path.join(dir, 'meetings.json'), JSON.stringify(meetings));
  return dir;
}

const sampleMeeting = {
  id: 'export-meeting-1',
  title: 'Synthetic project kickoff',
  startedAt: Date.UTC(2026, 11, 8, 10, 0, 0),
  endedAt: Date.UTC(2026, 11, 8, 10, 20, 0),
  transcript: [
    { channel: 'them', text: 'The first milestone is Friday.', ts: Date.UTC(2026, 11, 8, 10, 0, 10) },
    { channel: 'you', text: 'I will prepare the release notes.', ts: Date.UTC(2026, 11, 8, 10, 0, 20) }
  ],
  summary: 'The team agreed on a Friday milestone.',
  keyPoints: ['Testing starts Thursday'],
  decisions: ['Keep the Friday milestone'],
  actionItems: ['Prepare release notes'],
  followUp: 'Confirm deployment readiness'
};

test('lists a saved meeting and copies/saves its complete Markdown', async ({ launch }) => {
  const profile = profileWithMeetings([sampleMeeting]);
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'onscreenly-meeting-md-'));
  const outputFile = path.join(outputDir, 'kickoff.md');
  const { app, page } = await launch({ profile });
  await openSettingsTab(page, 'keys');

  await expect(page.locator('#meeting-export-list')).toContainText('Synthetic project kickoff');
  await page.locator('#meeting-export-list [data-action="copy"]').click();
  await expect(page.locator('#meeting-export-status')).toContainText('Copied Markdown');
  const copied = await app.evaluate(({ clipboard }) => clipboard.readText());
  expect(copied).toContain('# Synthetic project kickoff');
  expect(copied).toContain('## Action Items');
  expect(copied).toContain('## Transcript');

  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath });
  }, outputFile);
  await page.locator('#meeting-export-list [data-action="save"]').click();
  await expect(page.locator('#meeting-export-status')).toContainText('Saved kickoff.md');
  const saved = fs.readFileSync(outputFile, 'utf8');
  expect(saved).toContain('# Synthetic project kickoff');
  expect(saved).toContain('Confirm deployment readiness');
  expect(saved).toContain('The first milestone is Friday.');
});

test('lets the user choose and clear a separate automatic export folder', async ({ launch }) => {
  const profile = profileWithMeetings([sampleMeeting]);
  const exportDir = fs.mkdtempSync(path.join(os.tmpdir(), 'onscreenly-auto-export-'));
  const launched = await launch({ profile });
  await openSettingsTab(launched.page, 'keys');
  await launched.app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
  }, exportDir);
  await launched.page.click('#meeting-export-folder-pick');
  await expect(launched.page.locator('#meeting-export-folder')).toHaveText(exportDir);
  await launched.page.click('#meeting-export-folder-clear');
  await expect(launched.page.locator('#meeting-export-folder')).toHaveText('No export folder selected.');
});
