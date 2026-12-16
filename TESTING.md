# Testing PDF Text Style

## Automated checks

Run `node --test tests/style.test.cjs` for simulations of the Zotero reader, settings, timer and menu events. The tests cover both modes, all 126 color and size combinations, changes across PDF tabs and restarts, initialization, and cleanup. Run `python3 build.py` to validate the package structure and update metadata.

## Desktop smoke test

Use two editable PDFs in Zotero Desktop 10.0.x.

| Step | Expected result |
| --- | --- |
| Set Add Text to blue, size 8 in PDF A. Insert two text boxes. | Both are blue at size 8. |
| Switch to an already open PDF B. Insert a text box. | Blue, size 8. |
| Change only the size of a single text box to 12 from its context menu. Wait half a second. | The next text annotation is blue at size 12. |
| Select an old text box. Change a highlight color. | The default for Add Text stays blue at size 12. |
| Quit and reopen Zotero. Add text again. | The last color and size persist. |
| Switch to fixed mode. Save red at size 10. Change the toolbar size temporarily to 6 and reopen the PDF. | Add Text returns to red at size 10. |
| Disable the plugin and reopen a PDF. | Zotero supplies its own defaults. Existing annotations are unchanged. |

## Reporting a problem

Include the exact Zotero and operating system versions, the mode, whether you used the toolbar or a text box menu, and steps to reproduce. Please hide personal information and private document content in screenshots.
