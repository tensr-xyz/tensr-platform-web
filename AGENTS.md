# Tensr platform web — agent instructions

Several agents work on this repo at the same time. `CLAUDE.md` and `.cursor/rules/tensr-agents-md.mdc` point here.

## Git workflow

The base branch is `development` (the Vercel preview branch). `main` is production and is released manually; do not open PRs against it unless asked.

1. Start every task in a new worktree. Never work in the main checkout.

   ```bash
   git fetch origin
   git worktree add ../tensr-platform-web-<task> -b agent/<task> origin/development
   cd ../tensr-platform-web-<task>
   pnpm install --frozen-lockfile
   ```

2. Bundle related tickets into one PR per round (see .cursor/rules/tensr-lessons.mdc).
3. Before opening the PR, rebase on the latest base and run the tests relevant to your change (commands in `.cursor/commands/tensr-prepush.md`). Paste their output in the PR or your reply. CI is the final gate: `typecheck` (tsc), `menu-catalog` (Jest), and `e2e` (mocked Playwright) are required on `development`, and the PR must be up to date with it.

   ```bash
   git fetch origin && git rebase origin/development
   ```

4. Never push to `development` or `main`. Push your branch, open a PR, and queue the merge.

   ```bash
   git push -u origin agent/<task>
   gh pr create --base development --fill
   gh pr merge --auto --squash
   ```

5. If CI fails, or the PR falls behind `development`, fix it on the same branch: rebase, then `git push --force-with-lease` to your own branch. Never force-push `main` or `development`, and never skip hooks (`--no-verify`). The pre-commit hook runs prettier and `next build`.
6. After the PR merges, clean up:

   ```bash
   cd ../tensr-platform-web
   git worktree remove ../tensr-platform-web-<task>
   git branch -D agent/<task>
   ```

### Shared machine

- Never run `git stash pop` or `git stash apply` on a stash you did not create.
- Never touch another worktree, another agent's branch, or someone else's dev server. Check a port with `lsof -nP -iTCP:<port> -sTCP:LISTEN` and use a free one (`pnpm dev -- --port <port>`).
- Use port 3000 only while Oliver has allowed it. He has allowed it now, until he says he needs it back. When he says "I need 3000 back", stop the server, check with `lsof -nP -iTCP:3000 -sTCP:LISTEN` that nothing is listening, and say it is free. Do not start 3000 again until he says it can be used. Startup and environment scripts must not start port 3000 unless he has allowed it.
- localhost:3000 always talks to the deployed dev API (`NEXT_PUBLIC_TENSR_API_URL=https://5qv9lg3s55.execute-api.us-east-1.amazonaws.com`). Never point it at a local API (uvicorn :8000) or change its API URL; a local API has no Stytch keys and sign-in breaks. Running the whole stack locally is paused until Ollie says otherwise. QA is localhost:3000 against that deployed dev API.
- `playwright.config.ts` serves on 3000 and `playwright.auth.config.ts` on 3001, and both reuse a server that is already listening. If another agent holds the port, do not stop it and do not test against it; leave Playwright to CI or point a throwaway config at a free port. While Oliver has not allowed 3000, do not start the Playwright server on 3000.
- Never dispatch `deploy-prod` in `tensr-api`.

## Slow work

Never raise a timeout to fix a failure. Measure which step is slow. If the work should be quick, make that step fast. If it is slow by nature (long chat answers, big exports, transcription, heavy models), run it as a background job: it shows progress, survives a page reload, stores its result, and shows a clear error if it fails.

## Ticket checks

Only numbered criteria count. Do not trust an Agent recheck. Recheck the criterion against current `development`. Last QA is the trusted result. A ticked box means a live QA pass. Check what is already built before building anything. Never move a ticket to Done. Live QA is Oliver's. Live QA uses localhost:3000 against the deployed dev API `https://5qv9lg3s55.execute-api.us-east-1.amazonaws.com`. Use port 3000 only while Oliver has allowed it. Agents never point the UI at a local API.

## In Review

Move a ticket to In Review as soon as it has at least one unticked criterion that is live on dev and ready to test, and none of its open PRs would change that criterion. Do not hold the move for an earlier QA fail if the fix is live and a reproducing test passes, for "live QA still needed", for other criteria that are not built yet, or for an open PR that changes a different criterion. Comment exactly in this shape: `Ready for QA: C1, C4. Not ready: C7 (not built), C8 (web #521)`. Never move a ticket to Done.

## Assistant contract

Clarification goes through `ask_clarifying_question` only (`tensr-api/app/assistant/agent_tools.py`). `force_clarify` reasons stay the closed set in `assess_turn_clarity` (`tensr-api/app/assistant/agent_clarity.py`): `empty_message`, `greeting_no_task`, `underspecified_run`, `underspecified_significance`, `underspecified_groups`, `column_clarification_reply`, `low_clarity`.

The tool set stays the seven names in the `agent_tools.py` module docstring: `read_data`, `run_analysis`, `data_edit`, `import_file`, `ask_clarifying_question`, `start_prep_playbook`, `run_data_quality_scan`. No code execution.

A new keyword or deterministic gate ships with a `FULL_BASELINE_CONTRACT` case in `src/lib/agent-loop-contract.ts` and `pnpm run check:agent-eval-promptfoo`. "What does X mean" stays `direct_text`. `\bmean\b` and `\bwhere\b` in `src/lib/run-agent-data-action.ts` (`shouldRouteMessageToDataIntent`) are known false positives.

Plan text comes from the tool-call args. `materialize_run_analysis_args` in the API derives it; `formatPlanVariablesLine` in `src/lib/chat-pending-action.ts` must show those args, not a second sentence. `chatFieldsAfterRunAnalysis` in `src/lib/agent-analysis-chat-fields.ts` keeps the plan in `content` and the report only in `resultMarkdown`.

Unsupported analysis types refuse. `regression` aliases `linear_regression` and is not a datasets route.

Results go through `stamp_result_provenance` in the API.

Do not say the work is done until the matching test command has been run and its output is shown. See `.cursor/commands/tensr-prepush.md`.

Skills, on demand, live in `.cursor/skills/`: `tensr-agent-loop`, `tensr-add-analysis`, `tensr-evals`, `tensr-stats-judgment`, `tensr-market-research`, `tensr-aws-debug`, `tensr-e2e`.

Agents in `.cursor/agents/`: `tensr-agent-reviewer`, `tensr-stats-reviewer`, `tensr-verifier`. Use `security-reviewer` for Stytch, CDK, IAM, or env changes.
