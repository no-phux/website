---
title: Who’s waiting for you
nav: Who’s waiting for you
summary: With three agents going, one of them has usually stopped to ask you something. Here is how to find it, from the keyboard, from any terminal, and from a script.
description: Find the coding agent that is waiting for you, whether it is Claude Code, Codex, OpenCode or Grok, and wait for the next one from a script.
---

## Jump to the agent that’s waiting

Inside phux, press <kbd>Ctrl+A</kbd>, let go, and press <kbd>q</kbd>. You land in front of the agent that needs you. Answer it, then press <kbd>Ctrl+A</kbd> and <kbd>Q</kbd> to go back to what you were doing.

Press it again for the next one. In the desktop app, those agents say **needs you** in the sidebar.

## Look without going in

From any terminal:

```text
$ phux ls
SESSION  STATUS
web      needs you (1 agent waiting)
api      1 running
```

Sessions that need you come first. `phux attach web` takes you there.

If an agent is asking and phux doesn’t say so, check that its [plugin](/agents) is installed, then start the agent again.

## Be told

Leave this running in a spare terminal, or put it in front of anything that can make a noise:

```sh
phux agent wait --any --until blocked && say "Someone needs you"
```

It returns when the next agent stops to ask. `say` is a Mac command; use whatever you like.

An agent that was already waiting when you started doesn’t count: this waits for a change. Look at `phux ls` first.

## Many agents at once

In a script, give the wait a limit. It exits with 124 when time runs out.

```sh
phux agent list --json
phux agent wait --any --until blocked --timeout 600
```

The first prints every agent and its state. `blocked` is the word for “needs you”; [the others](/agent-reference#agent-states) are `working`, `idle`, `done` and `unknown`.

To wait for something other than an agent, wait for its words or for quiet:

```sh
phux wait --until "BUILD SUCCESSFUL" work
phux wait --idle 750 repl
phux watch --json work:1.0
```

## Next

[Let two agents work together](/agent-quickstart), or [answer from your phone](/clients).
