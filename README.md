# Markdown Annotator & Highlighter for AI

**English** | [한국어](README.ko.md)

Add comments and highlights right in the VS Code Markdown preview, then copy all your comments as a prompt for an AI agent. A collapsible table of contents is included.

The interface is in English, or in Korean when the VS Code display language is Korean.

![Markdown preview with the table of contents on the left, a highlight and two comments in the text, and the comment list at the bottom right](images/overview-en.png)

## Usage

1. Open a Markdown file, then open the preview (`Ctrl+K V`).
2. Drag to select text. Two small buttons appear next to the selection.
   - `💬` opens a box where you can write a comment. Click a commented passage to edit or delete the comment.
   - `🖍` highlights the selection right away. Click a highlight to add a memo to it, or to delete the highlight. A small dot marks highlights that have a memo.
3. The panel at the bottom right lists your comments. Click one to jump to it in the text, or press `✕` to delete it. `Clear` deletes all comments.
4. Press `Copy comments` to copy every comment to the clipboard as a prompt you can paste into an AI agent.

Comments and highlights are saved separately for each file, so they are still there when you reopen the preview. If the text changes and a comment can no longer be placed, it stays in the list.

A memo on a highlight looks like this:

![Dialog for writing a memo on a highlight](images/memo-en.png)

### Table of contents

Press `☰` at the top left of the preview to open or close a table of contents built from the document's headings.

- Click a heading to jump to it. The section you are reading is marked.
- `L1`, `L2` and `L3` show headings down to that level, and `All` shows every heading. Only the buttons that are useful for the current document appear.
- The arrow next to a heading folds or unfolds just that section.
- Drag the right edge to change the width. Double-click the edge to reset it.
- The button at the top right switches between floating the contents over the text (the default) and docking them beside it.

### Table alignment

Open the comment panel and press `⚙` to turn `Center tables` and `Center text in cells` on or off. Both are on by default, and the setting is saved for each file.

### Example of copied comments

```
File: d:/Documents/report.md

[Review item 1]
- Location: L42
- Text: "Revenue grew 60.5% year over year"
- Comment: Please check the source of this figure
```

## Installation

Search for `greenoceanplanet.markdown-annotate-highlighter` in the Extensions view (`Ctrl+Shift+X`).

To install from a file instead, download the latest `.vsix` from [Releases](https://github.com/greenoceanplanet/markdown-annotator/releases/latest), then choose **···** > **Install from VSIX...** in the Extensions view.

If you installed version 0.5.0 or earlier from a `.vsix`, uninstall it first. It has a different ID (`local.review-notes`), so VS Code treats it as a separate extension.

## Development

Open this folder in VS Code and press `F5` to try your changes in an Extension Development Host window. After editing the code, press `Ctrl+R` in that window to reload.

To package the extension and install it locally, run:

```
pnpm run release
```

Then close and reopen any Markdown preview to load the new version.
