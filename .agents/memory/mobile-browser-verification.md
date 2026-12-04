---
name: Mobile browser verification
description: Avoid false positives when checking Expo Router navigation and bottom-tab labels in Chromium.
---

Check route visibility and committed navigation, not just whether an element exists in the DOM. Before reloading after a back action, wait for the intended URL as well as a visible destination.

**Why:** Expo Router can retain earlier screens. A selector on a retained screen can satisfy a wait before navigation finishes, causing a reload of the previous profile instead of Discover.

**How to apply:** Browser checks should require visible targets and wait for the destination URL before reload or other navigation-sensitive actions.

Check the actual text height and inspect screenshots for bottom-tab labels; bounding-box containment alone is insufficient.

**Why:** A flex-shrunk label can be fully inside its button while showing only half its text. The JS bottom-tab item wrapper's padding does not override the internal button's padding.

**How to apply:** Reserve enough vertical space for icons, label line height, internal padding, and safe-area insets; assert that the full label line fits.
