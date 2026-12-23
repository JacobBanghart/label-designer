# Sync with Google Drive and Dropbox

Labels are saved in the browser they were made in. **Labels → Backup → Sync
with Google Drive** (or Dropbox) keeps a copy in the person's own cloud
storage, so the same labels are on every computer they use, with no account
here and no server of ours in between.

The code is in `src/cloud/`. It is off unless the build names an app
registered with the service.

## What it does

- One file, `No BS Labels.json`, holds every label, its data and the saved
  templates. It is an ordinary backup file: **Import backup…** opens it too.
- A sync reads that file, merges it with what is in the browser, changes both
  to match, and says what it did. It happens when the button is pressed, not
  in the background.
- A change made on one side goes to the other. A label changed on both sides
  is kept twice, the other one as an "(imported)" copy.
- A label deleted on one computer is deleted on the others at their next sync,
  into **Recently deleted**, unless it was changed there. The label that is
  open is never deleted, and if more labels are missing from the file than
  Recently deleted can hold, none are.
- A file that can't be read, or that a newer version wrote, is left alone.

Nothing is written over blindly: Dropbox replaces the file only if it is still
the version that was read. Google Drive has no such check, so its version is
looked up again just before writing; two computers syncing in the same instant
could still cost one of them its turn, and Drive keeps the old version.

## Privacy

- The browser talks to Google or Dropbox directly. The only other addresses
  the content security policy gains are their APIs; no script of theirs is
  loaded.
- It asks for the least each service offers: Google's `drive.file` (only files
  this app made) and Dropbox's app folder. It can't see anything else there.
- Access lasts a few hours and is kept in the tab's `sessionStorage`. Closing
  the tab forgets it, and the next sync asks again.
- The usage stats count that a Sync button was pressed and which one, never
  anything about the labels or the account ([telemetry.md](telemetry.md)).

## Turning it on for your own copy

Register an app with either service, and build with its public id. The site
must be served over HTTPS. Never put an app _secret_ in the build: this site
has no use for one.

**Dropbox** ([app console](https://www.dropbox.com/developers/apps)): a scoped
app with **App folder** access, the permissions `files.content.read` and
`files.content.write`, and the redirect URI `https://<your site>/app`. Leave
"Allow public clients (Implicit Grant & PKCE)" on. Build with
`SITE_DROPBOX_APP_KEY=<app key>`.

**Google** ([Cloud console](https://console.cloud.google.com/)): turn on the
Google Drive API, set up the consent screen for external users with the scope
`.../auth/drive.file`, publish it, and create an OAuth client of type **Web
application** with the redirect URI `https://<your site>/app`. Build with
`SITE_GOOGLE_CLIENT_ID=<client id>`.

The build adds the services' API addresses to the content security policy in
`dist/_headers`. nginx's policy (`deploy/security-headers.conf`) is not
changed, so the Docker image needs them added to `connect-src` by hand.

Google hands the access straight to the browser (OAuth's implicit grant).
Google describes that as its older way, but its newer one has a website's
server exchange a code using a secret, and there is no server here.
