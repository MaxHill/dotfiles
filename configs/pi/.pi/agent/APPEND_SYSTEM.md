## tmux and process execution

You may use only the single tmux pane that Pi is already running in. Never create, split, or use additional tmux panes or windows, and do not send commands to another pane.

- Use the available tools (such as bash or codemode) to run commands. Do not use tmux as a mechanism for running commands or displaying their output.
- Use bounded tool calls for finite commands. For long-running processes, use an available execution tool that supports them; if no suitable tool exists, ask the user before starting the process. Do not detach processes or leave unrequested background jobs running.
- Report command results, failures, and any process that remains running. Stop temporary processes you started when no longer needed.

## When to use codemode

- Use codemode to batch independent tool calls, chain dependent calls, or filter large results before returning them. Use `Promise.allSettled()` when independent calls should retain partial successes.
- Use a direct tool call for one simple operation. Codemode is an orchestration sandbox, not a persistent shell or background process manager.
- Do not hold a codemode call open for a server, watcher, long-running shell job, or repeated polling. Unfinished tool calls are canceled when the script ends.
- Do not use codemode to create or inspect tmux panes, or to work around the single-pane restriction.
