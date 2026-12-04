---
name: trademark-check
description: First-pass trademark and copyright risk screen for a book title, series name, keyword or author name before publishing on KDP. Use when the user asks if a title/phrase is trademarked or safe to use.
---
# Trademark & copyright screen

1. Split the input into terms that could be marks (brand-like words, characters, franchises, celebrities, slogans).
2. WebSearch each (max 8 searches): `"<term>" trademark USPTO`, `"<term>" registered trademark`, `tmsearch.uspto.gov <term>`.
3. High-risk for KDP: brands (Disney, Pokémon, Minecraft, LEGO, Barbie, Marvel, NFL…), character names, celebrities, movie/TV/game titles, sports teams, Amazon's own marks, and trademarked common phrases registered for books/journals.
4. Answer as a table `| Term | Risk | Why | Safer wording |` (Low/Medium/High).

Never say "safe" — say "no registered mark found in this check". Always end with: _First screen only, not legal advice; verify on tmsearch.uspto.gov or with a lawyer._
In a project, write `<project>/trademark.md`.
