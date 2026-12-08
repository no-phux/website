---
title: Split, swap, and move tmux-style panes from a script
nav: Arrange panes
summary: tmux split-window, swap-pane, and join-pane arrange panes from a script. phux spawn, swap-pane, mv, and insert-pane do the same without attaching, and keep each pane's process, scrollback, and id.
description: Split, swap, move, and resize panes from a script with phux spawn, swap-pane, mv, insert-pane, and resize, paired with their tmux equivalents.
---

`@7` and `@9` are panes that exist now. `phux ls work` lists a session's panes, and `phux new --json -s work` prints the id of a new session's first pane.

```sh
phux spawn --target @7 --split vertical -- npm run dev
phux swap-pane @7 @9
phux mv --split vertical @9 review:0.0
```

`phux spawn --target @7` creates a pane beside `@7` and prints its id. `--split vertical` puts the panes side by side, and `--split horizontal`, the default, stacks them. tmux uses the opposite words: `split-window -h` is `--split vertical`. `--ratio` is the share `@7` keeps, strictly between 0 and 1. It defaults to 0.5. tmux's `-p` and `-l` size the new pane instead. Anything after `--` runs in the new pane instead of your shell.

`phux swap-pane` exchanges two panes in one session. The split sizes stay where they were, and each pane's process and scrollback move with it. Panes in two sessions are refused with exit 2; move one with `phux mv` first.

`phux mv @9 DEST` moves a pane with its process, scrollback, and id. When `DEST` is a pane, `@9` is placed beside it, in another session if `DEST` is in one, and takes `--split` and `--ratio` the same way `spawn` does. When `DEST` is a session name, `@9` joins that session but is not placed in its layout. `phux insert-pane` then places it.

None of these attach, and none needs a terminal.

## Place a pane you already have

```sh
phux spawn --json -c /tmp
phux insert-pane --split vertical --ratio 0.3 @7 @9
```

`phux spawn` without `--target` creates a pane in the most recently active session without placing it in a layout. `phux insert-pane @7 @9` places `@9` beside `@7`. Both panes must be in one session, and `@9` must not be in the layout yet. A pane that is already placed is refused with exit 2; use `phux mv` for it.

## Set a pane's size

```sh
phux resize @7 120x40
```

`phux resize` gives a pane an exact size in cells, with no client attached. It reads the size back and exits nonzero if the server did not apply it. With the default `window-size = "smallest"`, the next client that attaches, detaches, or resizes recomputes the size. Set `window-size = "manual"` when a size must hold. In the terminal UI, <kbd>C-a</kbd> <kbd>H</kbd> <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> move a split's divider.

## Coming from tmux

| tmux | phux |
| --- | --- |
| `split-window -h -t %7` | `phux spawn --target @7 --split vertical` |
| `split-window -v -t %7` | `phux spawn --target @7` |
| `swap-pane -s %7 -t %9` | `phux swap-pane @7 @9` |
| `join-pane -s %9 -t %7` | `phux mv @9 @7` |
| `resize-pane` | <kbd>C-a</kbd> <kbd>H</kbd> <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> in the terminal UI |
| prefix <kbd>{</kbd> <kbd>}</kbd> swap panes | <kbd>C-a</kbd> <kbd>{</kbd> <kbd>}</kbd> switch split tabs; swap with `phux swap-pane` |

Each command's other flags are in the [command reference](/reference/cli). Targets other than `@N`, such as `work:0.1`, are in [Driving terminals from scripts](/scripting#targets).

## Sort panes into sessions

`phux organize --dry-run` prints which sessions each pane would move to, grouped by repository and task, and changes nothing. Without `--dry-run` it moves them. Every process keeps running, and `phux organize --undo` reverses the last run. When `TYPESAFE_API_KEY` is set, or the `organize.jev-key-command` setting prints a key, a model judges each pane from its name, title, directory, and repository, never its screen. `--offline` decides by repository alone and sends nothing off the machine.

## Next

- [Run a command in a pane](/pane-command)
- [Driving terminals from scripts](/scripting)
