# Project integrity and recovery

## Editing references

Open a saved project, select the object, then insert an editing reference. The panel supplies the project it actually displayed (`expected`); the plugin verifies it against the authorized directory before issuing references. If the selection is stale, reopen the reference menu after reviewing the updated document.

Editing references bind to the selected content as well as the session, turn, revision and timestamp. An external HTML edit need not change either manifest clock. A changed target invalidates an unsent editing reference. During a turn, the original observed version remains the merge base: overlapping edits fail, independent changes can merge. The repository compares the exact pre-save document and rechecks the disk fingerprint after asynchronous permission checks. A pinned delivery reference remains a read-only query of its original version. Losing directory access invalidates both kinds of reference.

## Disconnected drafts

A closed or revoked directory is no longer watched or available to the agent. A clean document closes. A pending or failed edit remains in the current workbench **in memory only**. Closing the window, reloading or terminating the process can lose that draft. A detached document cannot be edited, autosaved, snapshotted or silently replaced by another document with the same ID.

Before leaving the workbench, open **Version history**. Review the current draft, then choose one of these actions:

- **Save a local copy** and confirm. This creates an independent project with a new ID, without copying history. The original directory is not used. A failed copy leaves the draft available.
- **Discard draft** and confirm. This closes the detached document without deleting its source files.

After handling the draft, use the normal directory picker to authorize the original project again. A conflicting edit while still connected also offers a local copy; it does not resolve the conflict by overwriting the source. Hosts without the project-root grant API must be upgraded for external access. Local projects remain available.

## Repair one missing frame

1. Before damage occurs, save a named or delivery version. History is stored separately under the plugin's local data directory.
2. Open the affected project and **Version history**. Select a named or delivery version as A and choose the missing frame in the comparison selector. Check the historical preview or source against the current project.
3. Choose **Check missing-page repair**, review the selected version and file, then confirm. Canceling or changing the selection does not write files.
4. Verify the recovered page and save a new named version. Reopen the project to check the result.

The repository resolves the snapshot by ID, not by a renderer-supplied path or HTML. It restores only the missing independent frame's HTML, retaining the current layout, assets, healthy files and unrelated external changes. It updates the manifest, reopens the project and checks the result. A stale fingerprint, replaced file, mismatched project, untrusted snapshot, linked page, invalid file, multiple missing files or missing asset blocks this repair. Use an external backup for unsupported damage. Normal save cannot commit a placeholder. Handle any pending local draft before repairing the original.
