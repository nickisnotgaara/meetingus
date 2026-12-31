# Meetingus Auto Answer Decision Layer

Use this brief from the repository root when working on the Meetingus auto-answer
decision path. Read the current source before editing; the goal is a small,
tested, platform-safe improvement, not a rewrite of the answer engine.

## Goal

Move the "should Meetingus answer this turn?" decision out of the generative
model where possible. The answer model should write text; a lightweight
decision model or the existing LLM judge should decide whether to answer, wait,
or stay silent.

Target flow:

```
speech endpoint detected
  -> decision backend evaluates the current turn
       answer with high confidence  -> generate and show an answer
       silent with high confidence  -> do nothing
       wait with high confidence    -> keep listening
       otherwise                    -> ask the existing LLM judge
```

The existing LLM judge remains the source of truth until shadow measurements
show that a faster backend is safe.

## Current code to inspect first

- `electron/premium/autoAnswer.ts` and the auto-answer service wiring in
  `electron/` contain the live decision flow and answer sequencing.
- `electron/services/` contains the runtime services that connect transcript
  updates, answer generation, and desktop windows.
- `electron/intelligence/autoAnswerGate.ts` gates when auto-answer is active.
- `electron/services/autoAnswerModelAutoInstall.ts` manages optional local
  model installation for auto-answer.
- Related tests live under `electron/services/__tests__/` and
  `src/components/__tests__/`; read the relevant tests before changing a
  contract.
- `CLAUDE.md` defines the macOS and Windows engineering rules for this
  repository.

Do not assume paths or behavior from older designs. Confirm the current
modules, exports, flags, and tests in the checkout.

## Non-negotiable rules

1. **User privacy.** Meeting transcripts, names, and answers stay local unless a
   configured provider call is required. Never send real transcripts to a
   training or telemetry pipeline. Log only lengths, timings, and enum reasons.
2. **Keep the LLM judge.** Do not delete its prompt, parser, timeout handling,
   stale-answer protection, or tests. It remains the escalation and fallback
   path.
3. **Shadow first.** New decision logic runs beside the existing judge in
   shadow mode and records agreement before it can become authoritative.
4. **Measure every claim.** Record the command, dataset size, latency, and
   accuracy numbers for each experiment. Do not present estimates as measured
   results.
5. **No dataset leakage.** Evaluation fixtures are test-only. Keep them out of
   training data and check for near-duplicate leakage before training runs.
6. **Cross-platform contract.** Decision runtimes, ONNX providers, model paths,
   worker processes, and downloads must work on both macOS and Windows through
   injectable platform boundaries. Test both branches without mutating
   `process.platform`.
7. **No new paid dependency or hosted service without approval.** Ask before
   creating accounts, deploying infrastructure, or spending money. Keep keys in
   environment variables and never in the repository.
8. **No Python in the shipped app.** Any training or calibration tooling stays
   outside the packaged Electron app.
9. **Keep existing tests green.** Do not weaken or re-baseline a test to make a
   change pass.

## Suggested implementation order

### 1. Baseline and instrumentation

- Map the current answer/silent/wait decisions from the existing engine.
- Add a table of known misses and false answers using available fixtures and
  replay tests.
- Record the current judge baseline and the commands used to produce it.
- Keep the evaluation sets fixed during implementation.

### 2. Data and fixtures

- Build synthetic, non-user examples that match real meeting turns: short
  questions, follow-ups, backchannels, fragments, multi-speaker turns, and
  interrupted speech.
- Cover every supported meeting mode without copying evaluation cases into
  training data.
- Keep the split explicit: train, validation, calibration, and locked test.
- Document the label schema and the source/license of every public corpus.

### 3. Local decision model

- Start with a small classifier that can run through the existing ONNX runtime
  path and worker isolation.
- Define a pure request/result interface shared by the local backend, the LLM
  judge fallback, and tests.
- Use confidence thresholds for answer/silent/wait and escalate uncertain
  turns to the judge.
- Keep model download and loading lazy, typed, and optional. Report "model not
  installed" as a normal state, not a crash.
- Verify macOS and Windows execution-provider selection through injected
  platform tests.

### 4. Integration

- Add a feature flag with two safe modes: shadow (judge remains authoritative)
  and on (decision backend authoritative after rollout approval).
- Preserve stale-answer protection, cancellation, prefetch timing, meeting
  reset, and timeout behavior from the current engine.
- Add telemetry fields for backend choice, decision duration, chosen action,
  confidence, escalation, and shadow agreement. Do not include transcript text
  or participant names.
- Add tests for confident answer, confident silence, wait re-arm, escalation,
  timeout fallback, cancellation on meeting reset, and both platform branches.

### 5. Documentation and handoff

- Record results in the progress notes with measured numbers and exact
  commands.
- Leave unresolved product choices in the decisions log instead of guessing.
- Report what was verified on the current OS and what still requires physical
  macOS or Windows verification.
