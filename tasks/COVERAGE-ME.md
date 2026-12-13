# Coverage: group ME (packages/memory)

| Export or spec behavior | Card |
| --- | --- |
| `MEMORY_BLOCK_LABEL`, `MEMORY_BLOCK_OPEN`, `MEMORY_BLOCK_CLOSE` (memory-block-label.ts) | ME-100 |
| `sanitizeNote` (steps 1-9, 19 worked examples, `fixtures/memory-cases.json` sanitize) | ME-101 |
| `NOTE_LINE`, `parseNotes` (line grammar, garbage ignored, `fixtures` parse) | ME-102 |
| `readSliceText` (last N, oldest first, `(none)`, N <= 0; `fixtures` slice) | ME-103 |
| `createKeyedMutex` (per-run in-process mutex, promise chain) | ME-104 |
| `appendNotes` (id validation, first 5, dedupe, seq, 1000 cap, tmp + rename, stale tmp, crash safety, 20 parallel calls) | ME-105 |
| `createMemoryOps` -> `MemoryOps.sanitizeNote`, `appendNotes`, `readSlice`, `listNotes` | ME-106 |
