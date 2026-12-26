# Trace source behavior

- Identify the entry point, follow each relevant function or data transformation in order, and separate conditions from their effects. Include early exits and error paths.
- For cross-function conclusions, cite every essential link: where an input is selected or transformed, where it is passed, and where the result or error is produced. Do not confuse an original field value with a replaced value.
- If multiple conditions must hold, state the necessary preconditions; distinguish a guaranteed result from one that depends on missing data.
- Do not infer backend persistence, atomicity or behavior of unprovided code from a request type alone. Label unknowns. Follow the requested evidence format, quote exact lines if requested.
