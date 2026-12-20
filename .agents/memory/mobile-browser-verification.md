---
name: Mobile browser verification
description: Avoid false positives when checking Expo Router navigation and bottom-tab labels in Chromium.
---

Check route visibility and committed navigation, not just whether an element exists in the DOM. Before reloading after a back action, wait for the intended URL as well as a visible destination.

**Why:** Expo Router can retain earlier screens. A selector on a retained screen can satisfy a wait before navigation finishes, causing a reload of the previous profile instead of Discover.

**How to apply:** Browser checks should require visible targets and wait for the destination URL before reload or other navigation-sensitive actions.

Static route HTML is not proof that controls are interactive after a full-page navigation.

**Why:** Expo can show server-rendered Account controls before React hydrates them. An early language click was lost even though the selector was visible.

**How to apply:** After direct navigation, wait for the new route and its client session bootstrap, then verify the control's observable result before continuing.

For full-page navigation to the same URL, also verify that a new document has committed.

**Why:** Switching test accounts and reopening the same conversation can satisfy both URL and message-text checks in the old document. Interacting while it is being destroyed produces intermittent browser-context errors, not an application failure.

**How to apply:** Set a temporary document marker before navigation and wait for it to disappear in the complete new document, then wait for the account-specific interactive UI. A matching pathname alone is insufficient.

Do not assume native `accessibilityState.selected` becomes a selected-state attribute on a web button.

**Why:** The current Expo web button wrapper showed selected styling but omitted the DOM selection state. This also hid the choice from web assistive technology.

**How to apply:** Keep the native state and explicitly expose web toggle-button state with `aria-pressed`; browser tests must check the emitted semantics.

Check the actual text height and inspect screenshots for bottom-tab labels; bounding-box containment alone is insufficient.

**Why:** A flex-shrunk label can be fully inside its button while showing only half its text. The JS bottom-tab item wrapper's padding does not override the internal button's padding.

**How to apply:** Reserve enough vertical space for icons, label line height, internal padding, and safe-area insets; assert that the full label line fits.

Loaded image metadata is not proof that an image has been painted. Verify image-heavy feeds by scrolling each row into a realistic phone viewport, decoding visible images and inspecting the resulting screenshots.

**Why:** An artificially enlarged headless viewport showed blank card pictures despite complete images, valid dimensions and visible CSS. Normal phone-size row-by-row captures showed the pictures correctly. A metadata-only check would have reported success without examining what users see.

**How to apply:** Keep normal device dimensions for final visual checks. Use image decoding plus actual screenshots, rather than treating an oversized overview or `naturalWidth` alone as proof of rendering.
