---
title: Give your agent a terminal over MCP
nav: MCP for agents
summary: phux is a terminal multiplexer with a built-in MCP server (phux mcp). Add it to your agent and it can open terminals, type into them and read them.
description: Add `phux mcp` to your agent so it can open, read and type into your terminal panes.
---

Claude Code, Codex, OpenCode, Pi, Oh My Pi or Grok? [Their plugins](/agents) set this up for you.

For anything else, have your agent’s MCP settings run this:

```sh
phux mcp
```

Many agents keep those settings in a JSON file:

```json
{
  "mcpServers": {
    "phux": { "command": "phux", "args": ["mcp"] }
  }
}
```

Some take a command instead:

```sh
fx mcp add phux -- phux mcp
```

## See that it worked

Restart your agent and ask it, “Which phux panes are running right now?” It should call `phux_agent_list` or `phux_ls` and tell you.

## Tool names

An agent mostly needs six: `phux_snapshot` reads a pane, `phux_send_keys` types, `phux_run` runs a command and waits, `phux_wait` waits for output, `phux_agent_list` finds the other agents and `phux_agent_wait` waits for one.

`phux mcp --schema` prints all of them. [Each tool’s limits](/mcp-tools), and [which command it matches](/reference/parity).

These tools can type into your panes. The ones that end something or approve something ask for `confirm: true` first.

## Docs MCP server

A second server knows these docs and nothing else. It is hosted at `https://phux.sh/mcp`, and it can’t see or touch your terminals.

```sh
claude mcp add --transport http phux-docs https://phux.sh/mcp
codex mcp add phux-docs --url https://phux.sh/mcp
```

Its tools are `search_docs`, `get_page`, `get_install_command` and `latest_release`.

## Search without MCP

Any program can search the docs with a plain request. The answer is JSON: the ten best sections, each with its address, page, heading and text. Leave out `q` for every section.

[https://docs.phux.sh/search.json?q=detach+session](https://docs.phux.sh/search.json?q=detach+session)

Every page also has a Markdown twin: add `.md` to its address. [llms.txt](https://docs.phux.sh/llms.txt) is the short list, [llms-full.txt](https://docs.phux.sh/llms-full.txt) is everything.

## Next

[Any other agent](/other-agents), or [run one command in a pane](/pane-command).
