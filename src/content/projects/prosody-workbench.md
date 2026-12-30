---
title: "Prosody Workbench"
subtitle: "Poetry scansion, meter matching, rhyme search, and form validation"
description: "Scans multi-line verse against the complete CMU Pronouncing Dictionary, detects poetic licenses and caesurae, validates classical poetic forms, and searches 125,000+ words by stress pattern or rhyme."
pillar: "production"
docCode: "INT-007"
company: "agency-interregnum"
year: 2026
role: "Design & Engineering"
impact: "Live web app · 135k CMUdict pronunciations · 15 metrical feet · form validators"
stack: ["Node.js", "JavaScript", "HTML", "CSS", "CMUdict"]
url: "https://prosody-workbench.vercel.app"
repo: "https://github.com/johnbora/prosody-workbench"
visibility: "public"
status: "live"
featured: true
order: 7
published: true
---

## What it does

- Scans words, phrases, and full poems syllable by syllable using the full CMU Pronouncing Dictionary with a rule-based grapheme-to-phoneme fallback for out-of-vocabulary words.
- Lets you click any syllable to override stress, switch heteronym pronunciations by grammatical context, and place caesura marks between words.
- Flags feminine endings, catalexis, headless lines, elision and synaloepha, initial trochaic inversions, and pyrrhic-spondee pairs.
- Scores every line across all 15 classical feet and 8 line lengths, analyzes strict and slant rhyme schemes, and validates whole poems against Shakespearean and Petrarchan sonnets, blank verse, ballad meter, limericks, villanelles, heroic couplets, and Spenserian stanzas.
- Searches the full dictionary by stress pattern, syllable count, part of speech, rhyme sound, or example phrase, and proposes words and phrases that complete a partial line in a locked meter.
- Plays the scanned cadence aloud with adjustable tempo and includes a reference atlas of every foot and line length.
