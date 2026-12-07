# Meeting Markdown exports

Saved meetings can be copied to the clipboard or exported as `.md` files from **Settings → API keys → Your data → Meeting history**. Each export includes the meeting date, summary, key points, decisions, action items, follow-up and transcript when those fields are present.

## Automatic exports

Choose a separate export folder in the Meeting history section to save Markdown automatically whenever Onscreenly successfully generates or refreshes meeting notes. The same meeting uses a stable filename, so later notes updates replace that meeting's export rather than creating a new copy. Clearing the folder setting disables future automatic exports; it does not remove files already exported.

The Obsidian vault is a read-only knowledge source. Onscreenly refuses both manual and automatic export destinations inside the configured vault. Choose a separate folder outside it.

Deleting meeting history does not delete Markdown files that were already exported, because those files are owned by the user outside Onscreenly's meeting-history store.
