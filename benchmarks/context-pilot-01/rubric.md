# Closed semantic rubric (do not give to experimental agents)

16 binary points, two per question. Full point requires materially correct statement(s) and supporting citations covering the essential links, not merely a matching keyword. Exact quote validity is recorded separately from semantic correctness; an unsupported inference is not a fact. Mark a material contradiction as zero for the affected point. Unknowns earn credit only where genuinely not established. Grade both final answers and B's raw local claims independently; for those claims aggregate by Q ID. Record missing/incorrect claims, material unsupported assertions, and citation errors separately. Do not repair answers after scoring.

| ID | Expected fact and source anchors |
|---|---|
| Q1a | Workbench useState lazy reads display and initial positions with workspaceId (GraphWorkbench:24–32); placement gets the initial positions (209–213). |
| Q1b | effect writes settings on `[workspaceId, settings]` (Workbench:124); graphViewState:16–36,65–68 localStorage default, JSON serialization, `stratum.graph.display.${workspaceId}`. |
| Q2a | checkbox assigns checked (GraphWorkspaceTools:125–126), parent passes `update={setSettings}` (Workbench:218–219), menu toggles (256–260), placement locked (209–213), Canvas initializes autoungrabify and updates it (198,211–214,249). |
| Q2b | missing nodesLocked in object gives true (graphViewState:39–46); distinct GraphExplorer passes no placement (GraphExplorer:112), Canvas fallback false (198,213). |
| Q3a | dragfree node event saves through placement only if present (Canvas:218–221); rememberPositions iterates all current nodes, compares both coordinates, saves only on change (34–43). |
| Q3b | cache updated by node ID, no deletion of absent nodes in rememberPositions (Canvas:34–44); Workbench callback writes positions (209–213), serialization uses entries and workspace positions key (graphViewState:35–36,87–89). |
| Q4a | Workbench node IDs from graphFileId(artifact_id) (Workbench:74–96), graphWorkspace:29–31 `file:${artifactId}`, matching validation and cache ID (Canvas:34–41; graphViewState:74–81); not revision ID. |
| Q4b | only array entries of length exactly two, string `file:` ID, non-null object and finite numeric x/y; invalid ignored, duplicate last valid wins via Map.set (graphViewState:70–84). |
| Q5a | remember existing positions before graph.json when preserveViewport and cache nonempty; laidOut only in that case, reuse known IDs (Canvas:251–266). |
| Q5b | new nodes near known neighbor or viewport center, spiral/bucket avoidance then remember; empty cache falls through to resize observer layout (Canvas:260–279,289–303). |
| Q6a | nonzero size guard, graph.resize, pan by half dimension difference only when preserveViewport and changed prior size (Canvas:280–288). |
| Q6b | no nodes => no layout; already laid out => one initial fit/center if !viewportReady, no repeat; otherwise layout/center/ready and save if preserveViewport (Canvas:289–303). |
| Q7a | menu disabled for <2 nodes, increments layoutRequest and closes menu (Workbench:261–263); value passed to Canvas (209–213), defaults to zero (Canvas:199). |
| Q7b | effect guards falsy request, missing graph or empty nodes; layout, ready, remember with save; no nodesLocked check in this handler (Canvas:308–314). |
| Q8a | localStorage access/get/JSON parse failures return undefined, missing/unusable values default or empty map; set/serialize failures swallowed (graphViewState:16–32,39–51,70–84). |
| Q8b | no remote sync demonstrated by scoped files; Workbench initial state uses mount-time lazy initializers (30–31); graph Canvas effect initializes graph/cache at mount (208–218,247). Cannot infer parent remount behavior, reinitialization on every workspace change or cross-device sync; cite code bounding the claim, not external facts. |

Important: semantics of third-party Cytoscape helpers beyond observed calls are out of scope. Do not treat Q8 unknown as assertion that remount or sync never happens. A and B have same scoped source; A may use targeted search (not forced full read), B may use targeted evidence verification or fall back on scoped files. Record fallback, not disqualify unless scope/other protocol violated.
