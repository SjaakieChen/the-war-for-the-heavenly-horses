# The War for the Heavenly Horses

[Read](https://sjaakiechen.github.io/the-war-for-the-heavenly-horses/) · [Write on Yoga](https://yoga-jiaqi.taile0df21.ts.net:8447/write/)

Use the private desk over Tailscale. Synced means Yoga confirmed the complete current draft set and GitHub checks passed. Click the status to check again. Offline edits stay in the current browser and retry automatically when the connection returns. If local saving fails, use Download backup before closing the tab.

The Pages editor at /write/ stores drafts in that browser. Refresh checks the public index. Send to Yoga opens a private copy of the active piece for review. It does not publish. If the two versions differ, the desk keeps both.

**Publish makes the selected piece public.** A Post appears in the timeline and has its own address. An Archive entry is a standalone page. Edits holds changes to a published piece until you publish again or discard them. Published opens the live version for comparison. The title page gives way to the timeline after the first post.

Select body text and click Highlight, or press Ctrl+Shift+H. Add an optional comment and press Enter. Click the passage to change the comment or remove the highlight. Highlights are private reminders for a later citation pass. In synced drafts, each marked run carries a highlightId and the optional comment lives in the draft's highlightComments map under that ID. A passage can span multiple runs. Publishing excludes these markers and comments.

The media pane supports image and PDF previews, YouTube, hosted MP4 and sandboxed interactive demos. Media files are prepared separately. Private images and PDFs linked in a piece are included when it is published. Private demo bundles require a separate release.

## Organization

Only this folder is the public repository. Keep research, game files, manuscript backups and private assets outside it.

- The publisher creates entries in _posts and pages as you publish. Pull main before local development.
- Layouts, includes, styles and assets define the reader and editor. Public media goes in assets/evidence and its manifest lives in _data/evidence.json.
- The private service runs publisher/server.py as horses-publisher.service on Yoga. Source and state are separate. Deploy runtime updates separately and preserve the private state directory.
- GitHub Actions runs tests, adds timestamps in the build copy, then builds Jekyll and deploys Pages. The workflow lists the test commands. Browser checks in scripts use Playwright and Edge against local fixtures.
