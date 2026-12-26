# Complete, compact source traces by range

- Treat each question as a small checklist. For each requested subpart, identify the entry, transformations or guards, observable action/result, and error or early-exit path where relevant. Check the question once more before returning. Do not silently drop a subpart because a related fact was found.
- For a cross-file chain, identify where values are produced, passed and consumed; cite each essential link. A caller name or a request type alone is not proof of what another module does.
- Preserve necessary conditions, defaults, missing-field cases, exceptions and competing branches. Distinguish absence of a stored object from absence of a field in a valid object.
- Group related findings under the corresponding question ID, normally one or two claims per question; avoid separate claims repeating the same fact. Evidence should be the smallest complete line ranges that substantiate the claim. In range-only mode provide only path/startLine/endLine, never quote text; the toolkit retrieves it. Reuse an identical range rather than inventing a second citation.
- Explicitly mark unknowns and unsupported conclusions, especially behavior outside supplied files. Do not claim that a matching range establishes semantic truth. Keep the final report compact enough for the downstream agent to review without re-reading all source.
