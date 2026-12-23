# Saving labels to a folder

Labels are saved in the browser they were made in. **Labels → Backup → Save to
a folder…** also keeps them in a file on the person's own computer. If the
folder is one that Google Drive, Dropbox, OneDrive or iCloud syncs, that
program carries the file to their other computers, and picking the same folder
there gives them the same labels.

There is no account, no server and no network request, so it works the same
on a self-hosted copy, with nothing to set up. The code is in `src/cloud/`
(`folder.ts`, `sync.ts`, `merge.ts`) and `src/ui/useFolderSync.ts`.

## Where it works

Chrome, Edge and other Chromium browsers on a computer, over HTTPS or on
`localhost`. Firefox and Safari don't let a page keep a folder, and phones have
no synced folder to pick, so the option isn't shown there. **Export all
labels** and **Import backup…** work everywhere.

## What it does

- One file, `No BS Labels.json`, holds every label, its data and the saved
  templates. It is an ordinary backup file: **Import backup…** opens it too.
- It is brought up to date when the editor opens, about ten seconds after a
  change, and when the tab is left. The editor looks for changes from another
  computer when the tab comes back into view, and once a minute.
- The browser may ask for permission again on a later visit. Until it is
  given, nothing is written, and the editor says so. Chrome and Edge offer to
  allow it on every visit.
- A file that can't be read, or that a newer version wrote, is left alone.
- **Stop saving there** leaves the file as it is.

## How two computers are merged

Each label in the file has a version: a count of the changes each computer has
made to it. A version that includes everything another one does is later.

- The later version wins.
- If each computer changed a label without seeing the other's change, both are
  kept, the other one as an "(imported)" copy.
- A deleted label leaves its version in the file. It is deleted on the other
  computers too, into **Recently deleted**, unless it was changed there since.
  A label that is open is deleted once another one is opened.
- A label that is only missing from the file is not deleted. It is put back.
- If this browser's own storage is damaged, or more than ten labels disappear
  from it at once, that is not treated as deleting them.

The versions are there because the program that syncs the folder decides which
file wins, and it can bring back an old one or set this computer's aside. Then
each browser still has its own labels, knows which are newer, and puts them
back in the file. A "conflicted copy" that Drive or Dropbox leaves beside the
file is not read, and can be deleted.
