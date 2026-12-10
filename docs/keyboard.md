# Keyboard shortcuts

Press `?` in the app, or the `?` button in the toolbar, for the same list.

| Key                                        | Action                             |
| ------------------------------------------ | ---------------------------------- |
| `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z`          | Undo / redo                        |
| `Ctrl/Cmd+S`                               | Save now (it also saves as you go) |
| `Ctrl/Cmd+C` / `Ctrl/Cmd+X` / `Ctrl/Cmd+V` | Copy / cut / paste elements        |
| `Ctrl/Cmd+V` with an image or PDF copied   | Import it                          |
| `Ctrl/Cmd+D`                               | Duplicate selection                |
| `Delete` / `Backspace`                     | Delete selection                   |
| `Enter` on the canvas                      | Edit the selected text             |
| Scroll over selected text                  | Resize the type                    |
| `Tab` / `Shift+Tab` on the canvas          | Select the next / previous element |
| `Ctrl/Cmd+A`                               | Select all                         |
| `Shift`+click                              | Add/remove from selection          |
| `Escape`                                   | Deselect                           |
| Right-click, `Shift+F10` or `Menu`         | Commands for the selection         |
| Arrow keys                                 | Nudge by one device pixel          |
| `Shift` + arrows                           | Nudge by ten                       |
| `Ctrl/Cmd+]` / `Ctrl/Cmd+[`                | Bring forward / send back          |
| Hold `Alt` while dragging                  | Suspend snapping                   |
| Hold `Shift` while rotating                | Rotate freely, without 15° steps   |
| Hold `Shift` while resizing an image       | Stretch it out of proportion       |
| Hold `Shift` on a shape or text corner     | Resize it in proportion            |
| `Alt+↑` / `Alt+↓` on a saved label         | Reorder the label list             |
| `Alt+↑` / `Alt+↓` in Layers                | Bring forward / send back          |
| `V`                                        | Select/move tool                   |
| `T`                                        | Add text and type it               |
| `R` / `O`                                  | Rectangle / ellipse                |
| `L` / `A`                                  | Line / arrow                       |
| `P`                                        | Freehand pen                       |
| Click, or `Enter`, with a shape tool       | Place a shape without dragging     |
| Scroll anywhere but selected text          | Pan the view                       |
| `Shift`+scroll                             | Pan sideways                       |
| Hold `Space` and drag                      | Pan the view                       |
| Right- or middle-drag                      | Pan the view                       |
| `Ctrl/Cmd`+scroll, or pinch                | Zoom at the pointer                |
| `Ctrl/Cmd++` / `Ctrl/Cmd+-` / `Ctrl/Cmd+0` | Zoom in / out / fit                |
| `?`                                        | Show these shortcuts               |

## Units and precision

Positions and sizes can be typed directly in the inspector, in inches,
millimetres, or device pixels — pick with the Units control in the toolbar.
Font sizes are in points, as type conventionally is.

Geometry is always _stored_ in device pixels at the label's DPI, and converted
only for display, so switching units never rewrites your document or
accumulates rounding drift.
