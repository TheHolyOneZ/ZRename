# Changelog

All notable changes to ZRename are listed here, newest first.
Downloads for every version are on the
[releases page](https://github.com/TheHolyOneZ/ZRename/releases) and at
[zsync.eu/zrename](https://zsync.eu/zrename/).

## [0.1.9] — 2027-01-01

Your own rules can be searched by name, which helps when many of them are the
same type.

### New

- **Search your rules.** The **Search Rules** field above the rule list shows
  only the rules whose name contains what you type, for example `underscore` for
  "Replace underscores". Upper and lower case do not matter, and a rule without
  its own name is found by its type. <kbd>Esc</kbd> or an empty field brings the
  full list back. Hidden rules keep working and the preview does not change.
  ([#12](https://github.com/TheHolyOneZ/ZRename/issues/12))

### Changed

- The search field and the **Add** button stay in view while you scroll through
  a long list of rules.
- A rule card shows more of a long custom name. The rule type next to it is cut
  off first.
- While a search hides the selected rule, shortcuts such as <kbd>Delete</kbd> and
  <kbd>Space</kbd> leave it alone. Adding a rule or loading a preset clears the
  search.

## [0.1.8] — 2026-12-29

The folder you drop in can be renamed as well, rules can be searched by name,
and undo puts folders back together with everything in them.

### New

- **Rename the dropped folder itself.** Tick **Include the dropped folder
  itself** in the filters and the folder shows up in the preview next to what is
  in it, without its neighbours. ZRename keeps the folder open under its new
  name. On the command line it is `--include-root`.
  ([#11](https://github.com/TheHolyOneZ/ZRename/issues/11))
- **Search in the Add menu.** Type part of a rule's name, for example `num`, and
  pick it with the arrow keys and <kbd>Enter</kbd>.
  ([#10](https://github.com/TheHolyOneZ/ZRename/issues/10))

### Fixed

- Undo left files behind when a folder and its contents were renamed in one go,
  and when files had swapped names or moved up a name each. It now goes back
  through the steps in reverse. This also works for batches from older versions.
- Changing only upper and lower case of a folder and of the files in it no
  longer fails on Windows.
- Files you dropped in stay in the list under their new names after Apply.
- Unticked files stay unticked when a filter changes. Before, the tick could move
  to another file.

## [0.1.7] — 2026-12-21

ZRename speaks six languages, rules can be moved to another computer in one
file, and menus should no longer open empty on NVIDIA.

### New

- **ZRename in your language.** English, German, Spanish, French, Brazilian
  Portuguese and Simplified Chinese. It follows your system, and **Settings →
  Language** switches it without a restart. Error messages, the preview and the
  presets that ship with the app are translated too.
  ([#6](https://github.com/TheHolyOneZ/ZRename/issues/6))
- **Export and import rules.** The new **⇅** button above the rule list writes
  all rules to a TOML or JSON file, with their order, names, on/off state, scope
  and options, and reads them back. The file is checked first. If you already
  have rules, you see what is in the file and choose to replace yours or add the
  new ones after them. A file that cannot be used changes nothing.
  ([#9](https://github.com/TheHolyOneZ/ZRename/issues/9))

### Fixed

- **Menus that open without text.** On NVIDIA with Linux, lists such as **Order
  by** still opened empty in 0.1.6. Moving the mouse showed that the text was
  there and only got lost the first time the menu was drawn. Menus now open in
  their final place and draw themselves a second time right away. The CPU
  drawing added in 0.1.6 did not help and is gone.
  ([#5](https://github.com/TheHolyOneZ/ZRename/issues/5))
- Loading a preset also uses its setting for **When a name is taken**. *Sanitise
  for USB/FAT32* adds (2), (3) as intended.
- Importing a preset no longer replaces one of yours that has the same name. It
  is added as *Name (2)*.

## [0.1.6] — 2026-12-20

Find & Replace can reach across the dot and understands lookarounds, and menus
on NVIDIA systems should show their text.

### New

- **Search the whole file name.** With **name** and **extension** both ticked, a
  rule changed each part on its own, so a pattern could never reach across the
  dot. Tick the new **as one** box next to them and the rule works on the whole
  file name, dot included.
  ([#8](https://github.com/TheHolyOneZ/ZRename/issues/8))
- **Lookarounds in regex.** Find & Replace, the regex tester and the **Name
  matches (regex)** filter accept lookahead `(?=…)` `(?!…)`, lookbehind
  `(?<=…)` `(?<!…)` and back-references like `\1`. A pattern that takes too
  long on one name leaves that file alone with a reason instead of stalling the
  preview. ([#8](https://github.com/TheHolyOneZ/ZRename/issues/8))

### Fixed

- **Menus show their text on NVIDIA.** With NVIDIA's own driver on Linux, lists
  such as **Order by** opened with the highlight and check mark but without any
  text until the mouse moved over them. When ZRename finds that driver it now
  has WebKit draw text on the CPU.
  ([#5](https://github.com/TheHolyOneZ/ZRename/issues/5))
- **The preview marks what the rule removed.** When a removed piece could sit in
  two places, such as `tx` or `xt` in `txt`, the preview picked the later one,
  so removing `tx` from `test_e.txt` looked like `xt` was gone. It now marks the
  first place. ([#7](https://github.com/TheHolyOneZ/ZRename/issues/7))
- **Leave alone** also protects text in the extension when a rule is set to
  change the extension.

## [0.1.5] — 2026-12-17

New track numbers read correctly in the preview, and drop-down lists no longer
open empty.

### Fixed

- **Numbers show whole in the preview.** When one number replaced another, for
  example 31 becoming 03, the preview marked single digits, so the old name read
  as *3* with a struck-out *1* and the new one as a green *0* before the *3*. A
  number now counts as one piece: the old one is struck out whole and the new
  one is green. A single letter that two different words happen to share no
  longer splits a replaced word into pieces either.
  ([#4](https://github.com/TheHolyOneZ/ZRename/issues/4))
- **Drop-down lists show their entries when they open.** On some Linux systems
  a list such as **Order by** or **Position** opened empty, and the entries only
  appeared when the mouse moved over them. Menus now open in place without a
  fade-in. This covers every menu, including **Add**, the rule menu, **Dry run**
  and presets. ([#5](https://github.com/TheHolyOneZ/ZRename/issues/5))

## [0.1.4] — 2026-12-13

Dry run can save its file again, and typing a regex no longer fills the window
with error messages.

### Fixed

- **No more popups while you type a regex.** A pattern that is not finished yet
  shows one short reason under the field, such as *unclosed group*, and the
  other rules keep working. **Apply** and **Dry run** wait until the rule is
  fixed or turned off. Before, Apply could still use the last working version
  of the rules.
  ([#2](https://github.com/TheHolyOneZ/ZRename/issues/2))
- **Dry run saves its file.** It always failed with *not allowed by ACL*. The
  button now asks for CSV or Markdown first, so the file gets the right ending,
  and the dialog opens in your home folder. The other file dialogs do the same
  when there is no better folder to start in.
  ([#3](https://github.com/TheHolyOneZ/ZRename/issues/3))
- Error messages go away by themselves after 15 seconds, and the same message
  no longer piles up.
- The **Modified after** and **Modified before** filters work. They only gave an
  error before.
- You can type a comma in the **Extensions**, **Exclude** and **Only these**
  filters. Before, a list had to be pasted in.
- A filter that is not valid yet is explained under its field. It is no longer
  saved, which could stop every folder from opening after a restart.
- Size and date filters show their values again after a restart.
- The regex tester checks the same part of the name as the rule, so `(\d+)$` now
  matches `IMG_4821.JPG`. It also follows **Replace every match**.
- A Find & Replace rule with an empty **Find** field changes nothing. It used to
  put the replacement between all letters.
- The stand-in for missing tokens from **Settings** is used, and the token and
  path settings are kept when you open another folder or restart.
- The AppImage understands relative paths on the command line.

## [0.1.3] — 2026-10-27

### New

- **Name your rules.** Any rule in the Rules panel can now be given its own
  name, such as *Remove website names* or *Replace dots with spaces*, so a stack
  of several Find & Replace rules is easy to read at a glance. Double-click a
  rule, press <kbd>F2</kbd>, or choose **Rename** from the rule's menu. The rule
  type stays visible in a smaller label beside the name and in the tooltip.
  Clear the name to go back to the rule type. Names are saved with presets
  (as `label` in the TOML) and kept when you restart the app.
  ([#1](https://github.com/TheHolyOneZ/ZRename/issues/1))

## [0.1.2] — 2026-10-01

### New

- **Leave alone.** Find & replace, Case, Remove, Trim and Sanitise rules can be
  told which parts of a name to keep exactly as they are, with `*` as a
  wildcard. Leave-alone patterns are saved with presets.
- **Clear the history.** The History panel has a **Clear** button.
- **Close the folder.** A **✕** next to the folder name, or *Close the folder*
  in the command palette, empties the file list.

### Fixed

- Reading a large folder, for example on a network share, no longer makes the
  window stop responding. It runs in the background with a progress box.
- Undo no longer appears where the Apply button was, so it cannot be hit by
  accident straight after applying.
- The folder dialog opens in the current folder instead of the home directory.

## [0.1.1] — 2026-09-23

### Fixed

- Drop-down menus no longer close while you scroll them.
- The window can be resized from all four edges and corners again, including
  on Wayland.

### Improved

- <kbd>↑</kbd>, <kbd>↓</kbd> and <kbd>Enter</kbd> move through and pick items
  in open menus.

## [0.1.0] — 2026-09-04

- First public release.

[0.1.8]: https://github.com/TheHolyOneZ/ZRename/releases/tag/v0.1.8
[0.1.7]: https://github.com/TheHolyOneZ/ZRename/releases/tag/v0.1.7
[0.1.6]: https://github.com/TheHolyOneZ/ZRename/releases/tag/v0.1.6
[0.1.5]: https://github.com/TheHolyOneZ/ZRename/releases/tag/v0.1.5
[0.1.4]: https://github.com/TheHolyOneZ/ZRename/releases/tag/v0.1.4
[0.1.3]: https://github.com/TheHolyOneZ/ZRename/releases/tag/0.1.3
[0.1.2]: https://github.com/TheHolyOneZ/ZRename/releases/tag/0.1.2
[0.1.1]: https://github.com/TheHolyOneZ/ZRename/releases/tag/0.1.1
[0.1.0]: https://github.com/TheHolyOneZ/ZRename/releases/tag/1.0.0
