# YT Smart scroll

A Manifest V3 browser extension for Chromium-based browsers (such as Brave and Google Chrome) that enhances YouTube watch-page scrolling, floating playback, theme synchronization, and fullscreen suggestions navigation.

- **Creator:** Genie Codebase [GC]
- **Repository:** https://github.com/GenieCodebase/YT-Smart-scroll
- **Report an Issue / Feedback:** https://github.com/GenieCodebase/YT-Smart-scroll/issues/new
- **YouTube Channel:** https://youtube.com/@geniecodebase?si=ajhvhdA_pgtqo7KB

---

## Key Features

- **Mode-Aware Scrolling:**
  - **Default Mode (Theater OFF):** Keeps the right-side suggestions sidebar (`#secondary`) independently scrollable.
  - **Theater Mode:** Preserves unified scrolling across the player, comments, and suggestions.
- **Top-Layer Floating Player:**
  - Appears in the top-left area when scrolling past the main player in default or theater mode.
  - Stays above page content and comments while remaining behind the left navigation drawer when opened.
  - Supports dragging via the footer, play/pause and seek controls, click-to-play/pause, and double-click size toggling.
- **Medium & Mini Player Sizes:**
  - Defaults to **Medium** (`432x243`, clamped to viewport width) with a compact **Mini** (`300x169`) option and distinct resize icons.
  - Allows setting the default player size directly from the extension popup.
- **Automatic Theme Sync & Glass Footer:**
  - Automatically matches YouTube's Light and Dark themes for both the floating player footer and the popup interface.
  - Uses a blurred translucent glass footer and hides the large center play/pause bezel overlay.
- **Fullscreen Suggestions Drawer:**
  - Removes distracting fullscreen black gradient overlays.
  - Opens a taller, vertically centered suggestions panel on scroll down or via the bottom **Suggestions** button while hiding quick action and bottom controls without lifting them upward.
  - Closes on scroll up, the close button, or clicking outside the panel—restoring controls and preventing unintended play/pause on the outside dismissal click.
- **Issue Reporting & Uninstall Feedback:**
  - Provides quick links in `popup.html` for issue reporting, repository access, and the YouTube channel.
  - Configures `chrome.runtime.setUninstallURL` in `background.js` so uninstalling opens the feedback page.

---

## Project Structure

```text
YT-Smart-scroll/
├── manifest.json
├── background.js
├── styles.css
├── content.js
├── popup.html
├── popup.js
└── icon.png
