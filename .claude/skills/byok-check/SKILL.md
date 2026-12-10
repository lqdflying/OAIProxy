---
name: byok-check
description: Re-check VS Code remote BYOK support for OAIProxy and built-in custom endpoints, compare with the saved baseline, and report only changes. Use when the user invokes /byok-check in this project.
disable-model-invocation: true
---

Run the OAIProxy remote-BYOK status check.

1. Read these memory files first:
   - `/home/opc/.claude/projects/-home-opc-OAIProxy/memory/copilot-harness-remote-byok.md`
   - `/home/opc/.claude/projects/-home-opc-OAIProxy/memory/byok-recheck-schedule.md`
2. Run every command in the baseline file's **Re-check** section. Use the newest stable VS Code release and tag it reports. If `gh` fails, use `curl` against the same GitHub REST endpoints.
3. Read the newest stable release notes at `https://code.visualstudio.com/updates/v1_<N>` and the current official page `https://code.visualstudio.com/docs/agent-customization/model-providers`. Use a documentation MCP before web search.
4. Compare the live results with the saved baseline. Report only changes, with one line each for:
   - built-in Custom Endpoint/direct remote BYOK: version, setting, tracker or PR, and what changed;
   - extension-contributed providers such as OAIProxy: version, tracker, and what changed.
5. Update the baseline memory with the check date and verified changes. Update its pointer in `MEMORY.md`.
6. If today is on or after **Next due**, set **Next due** to the check date plus 15 days and update the `MEMORY.md` schedule pointer. If invoked early, leave the schedule unchanged.
7. Keep the reply concise and include source links for changed claims.

Constraints:
- Do not edit the repository, run tests, install software, create a review handoff, or propose a cron job.
- Never print API keys, endpoint credentials, or private environment values.
- If a check fails, report the failure, keep the existing due date, and retry in the next chat.
