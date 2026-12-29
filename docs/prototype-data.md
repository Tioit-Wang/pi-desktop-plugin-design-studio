# Prototype data and independent frame copies

## Simulation and authoring

The version 1 project still stores the complete JSON object in `mock-data/data.json` for both editable ZIPs and project directories. Loading, presenting or exporting does not migrate the project. The prototype panel and the shared preview, presentation, synchronization, standalone and viewer snapshot path use `simulationData` instead of serializing this storage object. Flow overrides remain simulation data. Editing initial values replaces only the simulation portion.

The adapter recognizes existing top-level published bundles (`dsPublished`), theme graphs (`dsVariables`) and nonempty custom library name lists (`dsLibraries`) by shape. Other names, nested objects and nonmatching values are user data. A legacy value identical in both name and shape to author data is inherently ambiguous and retains its author meaning. New simulation values can use even those names and shapes: only collisions are escaped under `$designStudio.simulation` as `{version: 1, values: {...}}` inside the existing free-form object. The escape key itself can also be entered as user data. Older readers preserve the object but do not decode those collisions. No separate project file, version bump or migration is required.

To verify, publish a component with a unique source marker without inserting it. Create a library and theme, replace initial values with `{"count":0}`, save, reopen and round-trip the editable ZIP. Check all three author resources and their assets remain editable, and the marker is absent from standalone, viewer and presentation HTML.

## Independent copies

A copy or variant gets fresh frame and interaction IDs and one element mapping shared across its default document and named states. Local actions, including scroll, target the copy even if the editor retained a stale destination. Same-project navigation and overlays to other frames keep their original destinations. Cross-project paste reports the number of omitted external routes, keeping the frame and its internal actions without binding to unrelated frames. Incoming routes and flow entries are not duplicated. Linked viewports keep their shared source; static copies have no states or copied actions.

To verify, copy a frame with a state switch and a scroll target in that state. Play both frames, change the copied action, and check the original still works. A static copy should not respond to those actions.
