# Contract-based tests

- Read the explicit contract and list the observable outcomes mentally before writing tests. Do not copy the implementation as the expected result.
- Cover each stated normal, boundary, and error case with an independent test and a decisive assertion. Use concrete expected values; do not accept either outcome or weaken assertions to make a test pass.
- If a contract requires exact calls, check arguments, call count and order, including forbidden extra calls. If it requires propagation, distinguish the original error from a replacement.
- Test the specified behavior, not invented features or unrelated internal structure. Do not change production code or add dependencies.
- Before returning, check that every requirement has an assertion that would fail on a plausible incorrect implementation. Return the requested format only.
