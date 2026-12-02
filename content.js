/**
 * YT Smart scroll - Content Script
 * Version: 1.0
 * Created by: Genie Codebase [GC]
 * Repository: https://github.com/GenieCodebase/YT-Smart-scroll
 */

(() => {
  "use strict";

  const state = {
    floating: false,
    dismissed: false,
    defaultSize: "medium",
    compact: false,
    pos: null,
    dragging: false,
    dragOffset: null,
    rafId: null,
    renderLoopId: null,
    fsOpen: false,
    suggestionCount: 0
  };

  const ICON_TO_MINI = `<svg viewBox="0 0 24 24"><path d="M4 14h4v4h2v-6H4v2zm6-8H8v4H4v2h6V6zm4 12h2v-4h4v-2h-6v6zm2-12h-2v6h6v-2h-4V6z"/></svg>`;
  const ICON_TO_MEDIUM = `<svg viewBox="0 0 24 24"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>`;
  const ICON_PLAY = `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>`;
  const ICON_PAUSE = `<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`;

  function onWatchRoute() {
    return window.location.pathname === "/watch";
  }

  function inFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function formatSec(val) {
    if (!Number.isFinite(val) || val < 0) return "0:00";
    const total = Math.floor(val);
    const min = Math.floor(total / 60);
    const sec = total % 60;
    return `${min}:${sec < 10 ? "0" : ""}${sec}`;
  }

  function getVideoEl() {
    return document.querySelector("#movie_player video.html5-main-video");
  }

  function syncTheme() {
    const app = document.querySelector("ytd-app");
    const isDark =
      document.documentElement.hasAttribute("dark") ||
      Boolean(app && app.hasAttribute("dark"));
    const light = !isDark;

    document.body.classList.toggle("yts-light", light);

    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ ytTheme: light ? "light" : "dark" });
    }
  }

  function getPlayerSize() {
    const baseW = state.compact ? 300 : 432;
    const baseH = state.compact ? 169 : 243;
    const maxW = Math.max(220, window.innerWidth - 16);
    const width = Math.min(baseW, maxW);
    const height = Math.round((width * baseH) / baseW);
    return { width, height };
  }

  function refreshSizeIcon() {
    const btn = document.getElementById("yts-size-btn");
    if (!btn) return;
    if (state.compact) {
      btn.innerHTML = ICON_TO_MEDIUM;
      btn.title = "Switch to Medium Player";
    } else {
      btn.innerHTML = ICON_TO_MINI;
      btn.title = "Switch to Mini Player";
    }
  }

  function layoutFloatWrap() {
    const wrap = document.getElementById("yts-float-wrap");
    const canvas = document.getElementById("yts-float-canvas");
    if (!wrap || !canvas) return;

    const { width, height } = getPlayerSize();
    const totalH = height + 44;

    document.documentElement.style.setProperty("--yts-w", `${width}px`);
    document.documentElement.style.setProperty("--yts-h", `${height}px`);
    canvas.width = width;
    canvas.height = height;
    refreshSizeIcon();

    if (!state.pos) {
      wrap.style.removeProperty("left");
      wrap.style.removeProperty("top");
      return;
    }

    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    const maxTop = Math.max(56, window.innerHeight - totalH - 8);
    const left = Math.min(Math.max(8, state.pos.left), maxLeft);
    const top = Math.min(Math.max(56, state.pos.top), maxTop);

    state.pos = { left, top };
    wrap.style.setProperty("left", `${left}px`, "important");
    wrap.style.setProperty("top", `${top}px`, "important");
  }

  function loadUserPrefs(done) {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.get({ defaultPopupSize: "medium" }, (res) => {
        state.defaultSize = res.defaultPopupSize === "mini" ? "mini" : "medium";
        state.compact = state.defaultSize === "mini";
        document.body.classList.toggle("yts-mini", state.compact);
        layoutFloatWrap();
        if (done) done();
      });
    } else if (done) {
      done();
    }
  }

  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "sync" && changes.defaultPopupSize) {
        state.defaultSize = changes.defaultPopupSize.newValue === "mini" ? "mini" : "medium";
        state.compact = state.defaultSize === "mini";
        state.pos = null;
        document.body.classList.toggle("yts-mini", state.compact);
        layoutFloatWrap();
      }
    });
  }

  // -------------------------------------------------------------------------
  // 1. Top-Layer Floating Player (Preserves Native YouTube Mouse Gestures)
  // -------------------------------------------------------------------------
  function syncFloatControls() {
    const video = getVideoEl();
    const playBtn = document.getElementById("yts-play-btn");
    const seek = document.getElementById("yts-float-seek");
    const clock = document.getElementById("yts-float-clock");
    if (!video || !playBtn || !seek || !clock) return;

    playBtn.innerHTML = video.paused ? ICON_PLAY : ICON_PAUSE;
    if (Number.isFinite(video.duration) && video.duration > 0) {
      seek.max = String(Math.floor(video.duration));
      if (!seek.dataset.scrub) {
        seek.value = String(Math.floor(video.currentTime));
      }
      clock.textContent = `${formatSec(video.currentTime)} / ${formatSec(video.duration)}`;
    }
  }

  function renderFrame() {
    if (!state.floating) {
      state.renderLoopId = null;
      return;
    }

    const video = getVideoEl();
    const canvas = document.getElementById("yts-float-canvas");
    if (video && canvas && video.readyState >= 2) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const cw = canvas.width;
        const ch = canvas.height;
        const vw = video.videoWidth || 16;
        const vh = video.videoHeight || 9;
        const scale = Math.min(cw / vw, ch / vh);
        const dw = Math.round(vw * scale);
        const dh = Math.round(vh * scale);
        const dx = Math.round((cw - dw) / 2);
        const dy = Math.round((ch - dh) / 2);

        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, cw, ch);
        try {
          ctx.drawImage(video, dx, dy, dw, dh);
        } catch (_) {}
      }
      syncFloatControls();
    }

    state.renderLoopId = requestAnimationFrame(renderFrame);
  }

  function bindDrag(footer, wrap) {
    footer.addEventListener("mousedown", (e) => {
      if (e.button !== 0 || e.target.closest("button")) return;
      const rect = wrap.getBoundingClientRect();
      state.dragging = true;
      state.dragOffset = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        moved: false
      };
      footer.classList.add("yts-dragging");
    });

    document.addEventListener("mousemove", (e) => {
      if (!state.dragging || !state.dragOffset) return;
      state.dragOffset.moved = true;
      state.pos = {
        left: e.clientX - state.dragOffset.x,
        top: e.clientY - state.dragOffset.y
      };
      layoutFloatWrap();
    });

    document.addEventListener("mouseup", () => {
      if (!state.dragging) return;
      const moved = state.dragOffset && state.dragOffset.moved;
      state.dragging = false;
      state.dragOffset = null;
      footer.classList.remove("yts-dragging");
      if (moved) {
        footer.dataset.dragged = "1";
        setTimeout(() => {
          delete footer.dataset.dragged;
        }, 120);
      }
    });
  }

  function ensureFloatWrap() {
    let wrap = document.getElementById("yts-float-wrap");
    if (wrap) return wrap;

    wrap = document.createElement("div");
    wrap.id = "yts-float-wrap";
    wrap.innerHTML = `
      <div id="yts-float-screen" title="Click: Play/Pause • Double-Click: Toggle Size">
        <canvas id="yts-float-canvas"></canvas>
        <div id="yts-float-bar">
          <button class="yts-bar-btn" id="yts-play-btn" type="button" title="Play / Pause">${ICON_PAUSE}</button>
          <input type="range" id="yts-float-seek" min="0" max="100" value="0" />
          <span id="yts-float-clock">0:00 / 0:00</span>
        </div>
      </div>
      <div id="yts-float-footer">
        <div id="yts-float-info" title="Scroll back to top">
          <div id="yts-float-title">YouTube Video</div>
          <div id="yts-float-channel">Channel</div>
        </div>
        <div id="yts-float-actions">
          <button class="yts-act-btn" id="yts-size-btn" type="button" title="Switch to Mini Player">${ICON_TO_MINI}</button>
          <button class="yts-act-btn" id="yts-top-btn" type="button" title="Return to Player">
            <svg viewBox="0 0 24 24"><path d="M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z"/></svg>
          </button>
          <button class="yts-act-btn" id="yts-close-btn" type="button" title="Close Floating Player">
            <svg viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);

    const screen = wrap.querySelector("#yts-float-screen");
    const playBtn = wrap.querySelector("#yts-play-btn");
    const seek = wrap.querySelector("#yts-float-seek");
    const footer = wrap.querySelector("#yts-float-footer");

    let clickTimer = null;
    screen.addEventListener("click", (e) => {
      if (e.target.closest("#yts-float-bar")) return;
      const video = getVideoEl();
      if (!video) return;

      if (clickTimer) {
        clearTimeout(clickTimer);
        clickTimer = null;
        state.compact = !state.compact;
        document.body.classList.toggle("yts-mini", state.compact);
        layoutFloatWrap();
      } else {
        clickTimer = setTimeout(() => {
          clickTimer = null;
          if (video.paused) {
            video.play().catch(() => {});
          } else {
            video.pause();
          }
          syncFloatControls();
        }, 250);
      }
    });

    playBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const video = getVideoEl();
      if (!video) return;
      if (video.paused) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
      syncFloatControls();
    });

    seek.addEventListener("input", () => {
      seek.dataset.scrub = "1";
      const video = getVideoEl();
      if (video) video.currentTime = Number(seek.value);
    });

    seek.addEventListener("change", () => {
      delete seek.dataset.scrub;
      const video = getVideoEl();
      if (video) video.currentTime = Number(seek.value);
    });

    const goTop = () => {
      if (footer.dataset.dragged) return;
      stopFloat();
      window.scrollTo({ top: 0, behavior: "smooth" });
    };

    wrap.querySelector("#yts-float-info").addEventListener("click", goTop);
    wrap.querySelector("#yts-top-btn").addEventListener("click", goTop);

    wrap.querySelector("#yts-size-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      state.compact = !state.compact;
      document.body.classList.toggle("yts-mini", state.compact);
      layoutFloatWrap();
    });

    wrap.querySelector("#yts-close-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      state.dismissed = true;
      stopFloat();
    });

    bindDrag(footer, wrap);
    refreshSizeIcon();
    return wrap;
  }

  function refreshFloatMeta() {
    const titleSrc = document.querySelector("ytd-watch-metadata #title h1 yt-formatted-string");
    const chanSrc = document.querySelector("ytd-watch-metadata ytd-channel-name #text a");
    const titleDst = document.getElementById("yts-float-title");
    const chanDst = document.getElementById("yts-float-channel");

    if (titleDst && titleSrc && titleSrc.textContent.trim()) {
      titleDst.textContent = titleSrc.textContent.trim();
    }
    if (chanDst && chanSrc && chanSrc.textContent.trim()) {
      chanDst.textContent = chanSrc.textContent.trim();
    }
  }

  function startFloat() {
    if (state.floating || state.dismissed || inFullscreen() || !onWatchRoute()) return;
    const video = getVideoEl();
    if (!video) return;

    ensureFloatWrap();
    syncTheme();
    refreshFloatMeta();
    layoutFloatWrap();

    state.floating = true;
    document.body.classList.add("yts-float-on");
    syncFloatControls();
    if (!state.renderLoopId) {
      state.renderLoopId = requestAnimationFrame(renderFrame);
    }
  }

  function stopFloat() {
    if (state.renderLoopId) {
      cancelAnimationFrame(state.renderLoopId);
      state.renderLoopId = null;
    }
    if (!state.floating) return;
    state.floating = false;
    state.pos = null;
    document.body.classList.remove("yts-float-on");
    const wrap = document.getElementById("yts-float-wrap");
    if (wrap) {
      wrap.style.removeProperty("left");
      wrap.style.removeProperty("top");
    }
  }

  function getAnchor() {
    const flexy = document.querySelector("ytd-watch-flexy");
    if (flexy && flexy.hasAttribute("theater")) {
      return (
        document.querySelector("#player-theater-container") ||
        document.querySelector("#full-bleed-container") ||
        document.querySelector("#player")
      );
    }
    return (
      document.querySelector("#player-container-outer") ||
      document.querySelector("#player")
    );
  }

  function checkScroll() {
    state.rafId = null;
    if (!onWatchRoute() || inFullscreen()) {
      stopFloat();
      return;
    }

    const anchor = getAnchor();
    if (!anchor) return;

    const rect = anchor.getBoundingClientRect();
    const h = rect.height > 40 ? rect.height : 320;
    const hidden = Math.max(0, -rect.top);
    const ratio = hidden / h;

    if (ratio > 0.5 || window.scrollY > h * 0.65) {
      startFloat();
    } else {
      state.dismissed = false;
      stopFloat();
    }
  }

  function onScroll() {
    if (!state.rafId) {
      state.rafId = requestAnimationFrame(checkScroll);
    }
  }

  // -------------------------------------------------------------------------
  // 2. Fullscreen Suggestions Panel + Quick Action Buttons & Controls Show/Hide
  // -------------------------------------------------------------------------
  function ensureFsBtn() {
    let btn = document.getElementById("yts-fs-btn");
    if (btn) return btn;

    btn = document.createElement("button");
    btn.id = "yts-fs-btn";
    btn.type = "button";
    btn.textContent = "Suggestions";
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openFsPanel();
    });

    const host = document.fullscreenElement || document.webkitFullscreenElement || document.body;
    host.appendChild(btn);
    return btn;
  }

  function ensureFsPanel() {
    let panel = document.getElementById("yts-fs-panel");
    if (panel) return panel;

    panel = document.createElement("div");
    panel.id = "yts-fs-panel";
    panel.innerHTML = `
      <div id="yts-fs-head">
        <span>Suggestions</span>
        <button id="yts-fs-close" type="button" title="Close">✕</button>
      </div>
      <div id="yts-fs-list"></div>
    `;

    const host = document.fullscreenElement || document.webkitFullscreenElement || document.body;
    host.appendChild(panel);

    panel.querySelector("#yts-fs-close").addEventListener("click", (e) => {
      e.stopPropagation();
      closeFsPanel();
    });

    const list = panel.querySelector("#yts-fs-list");
    list.addEventListener(
      "wheel",
      (e) => {
        e.stopPropagation();
        list.scrollTop += e.deltaY;
        if (list.scrollTop + list.clientHeight >= list.scrollHeight - 160 && e.deltaY > 0) {
          const sec = document.getElementById("secondary");
          if (sec) sec.scrollTop = sec.scrollHeight;
          setTimeout(populateFsSuggestions, 350);
        }
      },
      { passive: true }
    );

    return panel;
  }

  function populateFsSuggestions() {
    const panel = ensureFsPanel();
    const list = panel.querySelector("#yts-fs-list");
    if (!list) return;

    const items = document.querySelectorAll(
      "#secondary ytd-compact-video-renderer, #secondary yt-lockup-view-model"
    );
    if (items.length === state.suggestionCount && list.children.length > 0) return;

    const frag = document.createDocumentFragment();
    let count = 0;

    items.forEach((node) => {
      const link = node.querySelector("a#thumbnail, a.yt-lockup-view-model-wiz__content-image, a[href*='/watch']");
      const titleEl = node.querySelector("#video-title, h3 span, .yt-core-attributed-string");
      const chanEl = node.querySelector("#channel-name #text, .yt-content-metadata-view-model-wiz__metadata-text");
      const durEl = node.querySelector("ytd-thumbnail-overlay-time-status-renderer span, badge-shape .badge-shape-wiz__text");
      const imgEl = node.querySelector("img");

      const href = link ? link.getAttribute("href") : null;
      const title = titleEl ? titleEl.textContent.trim() : "";
      if (!href || !title) return;

      const match = href.match(/[?&]v=([^&]+)/);
      const thumb =
        (imgEl && imgEl.src && imgEl.src.startsWith("http") ? imgEl.src : null) ||
        (match ? `https://i.ytimg.com/vi/${match[1]}/mqdefault.jpg` : "");
      const dur = durEl && durEl.textContent.trim() ? durEl.textContent.trim() : "";

      const card = document.createElement("a");
      card.className = "yts-fs-card";
      card.href = href;
      card.addEventListener("click", (ev) => {
        ev.preventDefault();
        closeFsPanel();
        if (link) {
          link.click();
        } else {
          window.location.href = href;
        }
      });

      card.innerHTML = `
        <div class="yts-fs-thumb">
          <img src="${thumb}" alt="" loading="lazy" />
          ${dur ? `<span class="yts-fs-dur">${dur}</span>` : ""}
        </div>
        <div class="yts-fs-meta">
          <div class="yts-fs-title">${title}</div>
          <div class="yts-fs-chan">${chanEl ? chanEl.textContent.trim() : ""}</div>
        </div>
      `;

      frag.appendChild(card);
      count++;
    });

    if (count > 0) {
      list.innerHTML = "";
      list.appendChild(frag);
      state.suggestionCount = items.length;
    }
  }

  function openFsPanel() {
    if (!inFullscreen() || !onWatchRoute()) return;
    const panel = ensureFsPanel();
    const btn = ensureFsBtn();
    const fsRoot = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsRoot) {
      if (panel.parentElement !== fsRoot) fsRoot.appendChild(panel);
      if (btn.parentElement !== fsRoot) fsRoot.appendChild(btn);
    }
    populateFsSuggestions();
    state.fsOpen = true;
    document.body.classList.add("yts-fs-open");
    panel.classList.add("yts-fs-visible");
  }

  function closeFsPanel() {
    const panel = document.getElementById("yts-fs-panel");
    if (panel) panel.classList.remove("yts-fs-visible");
    state.fsOpen = false;
    document.body.classList.remove("yts-fs-open");
  }

  function setupFullscreenBehavior() {
    // Scroll Down -> show suggestions & hide controls/quick actions; Scroll Up -> hide suggestions & show controls
    window.addEventListener(
      "wheel",
      (e) => {
        if (!onWatchRoute() || !inFullscreen()) return;
        e.preventDefault();

        const panel = document.getElementById("yts-fs-panel");
        if (panel && panel.contains(e.target)) return;

        if (e.deltaY > 10) {
          openFsPanel();
        } else if (e.deltaY < -10) {
          closeFsPanel();
        }
      },
      { passive: false, capture: true }
    );

    // Clicking outside open panel closes it & restores controls without pausing/playing video
    document.addEventListener(
      "click",
      (e) => {
        if (!inFullscreen() || !state.fsOpen) return;
        const panel = document.getElementById("yts-fs-panel");
        const btn = document.getElementById("yts-fs-btn");
        if ((panel && panel.contains(e.target)) || (btn && btn.contains(e.target))) {
          return;
        }

        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closeFsPanel();
      },
      true
    );

    document.addEventListener(
      "pointerdown",
      (e) => {
        if (!inFullscreen() || !state.fsOpen) return;
        const panel = document.getElementById("yts-fs-panel");
        const btn = document.getElementById("yts-fs-btn");
        if ((panel && panel.contains(e.target)) || (btn && btn.contains(e.target))) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      },
      true
    );

    document.addEventListener("fullscreenchange", () => {
      const active = inFullscreen();
      document.body.classList.toggle("yts-fs-mode", active);
      if (active) {
        stopFloat();
        ensureFsBtn();
      } else {
        closeFsPanel();
        checkScroll();
      }
    });
  }

  // -------------------------------------------------------------------------
  // 3. Route & Theme Sync
  // -------------------------------------------------------------------------
  function markWatch() {
    const flexy = document.querySelector("ytd-watch-flexy");
    if (!flexy) return;
    if (onWatchRoute()) {
      flexy.setAttribute("yts-watch", "true");
    } else {
      flexy.removeAttribute("yts-watch");
    }
  }

  function boot() {
    syncTheme();
    loadUserPrefs(() => {
      markWatch();
      checkScroll();
      setupFullscreenBehavior();

      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener(
        "resize",
        () => {
          layoutFloatWrap();
          onScroll();
        },
        { passive: true }
      );

      const observer = new MutationObserver(() => {
        syncTheme();
      });
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["dark"]
      });

      window.addEventListener("yt-navigate-finish", () => {
        state.dismissed = false;
        state.suggestionCount = 0;
        state.compact = state.defaultSize === "mini";
        document.body.classList.toggle("yts-mini", state.compact);
        syncTheme();
        layoutFloatWrap();
        stopFloat();
        closeFsPanel();
        setTimeout(() => {
          markWatch();
          refreshFloatMeta();
          checkScroll();
        }, 250);
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();