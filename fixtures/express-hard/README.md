# express-hard

Synthetic fixture for code that static analysis cannot fully resolve: callbacks, dynamic `require`, computed route paths, an event emitter, a string-keyed container, `any` receivers, dynamic property calls and circular calls. It is analyzed, never installed or run. `ground-truth.json` follows `eval/GT-CONVENTIONS.md`, and its `notes` state the expected behavior for each case; editing a source file shifts line numbers, so update both together.
