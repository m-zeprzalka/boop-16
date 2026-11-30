---
inclusion: manual
---

# /preflight

When I run /preflight, check the repo against the submission checklist and report **PASS** or **FAIL** for each item, with the file or command that shows it. Do not change any file.

1. The public repo URL is in `README.md`.
2. `LICENSE` is MIT.
3. `.gitignore` does not ignore `.kiro`.
4. `skeleton/` exists and `apps/` has at least two game folders, each with `cartridge.json`, `logic.ts`, `scene.ts`, `index.html` and `main.ts`.
5. All games work from one URL: the console page lists every cartridge (the invariant tests prove each one is playable with one signal).
6. `README.md` is complete: run steps, test steps, therapist feedback, the privacy sentence, "Not a medical device", the library list with licenses, and the disclosure section.
7. `KIRO_USAGE.md` is complete and every file it names exists.
8. No secrets in the repo or in `docs/kiro-log/transcripts/` (API keys, tokens, passwords, private emails).
9. `npm run typecheck`, `npm test`, `npm run test:invariants` and `npm run build` all pass.

End with one line: the number of PASS items out of 9.
