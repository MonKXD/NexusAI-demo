# Nexus AI - project rules

Nexus AI is a smart community app, built new from scratch in this folder.
Read REQUIREMENTS.md, QUESTIONS.md, PLAN.md and docs/SENSORS.md first.

## Owner's rules
1. Create everything newly. Don't ask for or copy any earlier version, code,
   design or screenshots.
2. Ask before changing design, features or behaviour. Suggestions are welcome,
   but wait for approval before acting on them.
3. Ask every question in multiple-choice format, with your recommended option
   marked and a short reason. Always allow "Other".
4. The owner uses a Windows laptop and is not a mobile development expert.
   Give Windows commands and explain manual steps simply.

## Engineering rules
- One shared codebase for all platforms.
- Never put secret keys or real passwords in the app or in git.
- Never invent sensor readings. Show "--" for missing values and
  "Sensor offline" for stale ones. Never show fire status as safe without a
  current reading. Label demo data clearly.
- Label simulated features as demo.
- Build only the current phase in PLAN.md.
- Run type check, tests and build before saying a phase is done.
- State what is untested.
- Commit after the owner confirms a phase. Update PLAN.md.
