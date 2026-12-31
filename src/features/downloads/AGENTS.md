# Downloads

The shared part of all downloads: queue, storage choice, warnings, progress and the page "Downloads". A feature that
offers files has its own list of sources and calls `useStartDownload()` with a `DownloadJob`.

- `runner.ts`: works through the queue, one at a time. Native code and store come from outside (tests).
- `plan.ts`: what happens after a tap: blocked, choose a storage, ask (metered or little space), or start.
- `listing.ts`: parses the "Index of" pages of the servers.
- Native: `DownloadModule.java` around the plain Java classes in `download/` (JUnit tests without a device). Downloads
  continue with `Range` and `If-Range`; a zip is unpacked to temporary names first. The module updates the notification
  itself, JS timers don't run in the background.
- After a start of the app unfinished downloads are "interrupted". Nothing goes on without a tap.
- Sources: `<feature>/downloads/sources.json`, written by `yarn downloadSources`. Their `server` has to be declared in
  the feature's `onlineAccess.ts`, a test checks that.
- A finished download is in `completed` until the feature that offered it asked what to do with it.
- A download is passed on to another host only if the entry of its server declares it (`redirectsTo`).
- `DownloadRequest.recheck` is asked right before a start. Elevation tiles use it (`dem/recheck.ts`): a file that is
  in the folder then is never replaced.
- A finished zip is recorded (`leftovers`) and written before it is deleted; what is left is deleted at the next start.
