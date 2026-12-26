# Rust filesystem tests
- Use only a newly created unique fixture directory inside std::env::temp_dir(); create the exact file names from the contract. Do not use project files, environmental assumptions or shared paths.
- Distinguish missing file, empty file, invalid bytes and a directory instead of a file. Assert exact contents including whitespace and Unicode when required. For invalid UTF-8 write explicit invalid bytes with std::fs::write.
- Verify no mutation by reading original fixture bytes after calling the subject. Cleanup only the directory your test created, preferably with a Drop guard. Avoid platform-specific permission or symlink assumptions unless explicitly required.
- Use std only when specified, and return runnable tests with actual public API, not implementation details.
