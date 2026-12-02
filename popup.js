/**
 * YT Smart scroll - Popup Script
 * Version: 1.0
 * Created by: Genie Codebase [GC]
 */

document.addEventListener("DOMContentLoaded", () => {
  const sizeSelect = document.getElementById("default-size");

  function setTheme(theme) {
    document.body.classList.toggle("light", theme === "light");
  }

  chrome.storage.local.get({ ytTheme: "dark" }, (res) => {
    setTheme(res.ytTheme);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.ytTheme) {
      setTheme(changes.ytTheme.newValue);
    }
  });

  if (sizeSelect) {
    chrome.storage.sync.get({ defaultPopupSize: "medium" }, (res) => {
      sizeSelect.value = res.defaultPopupSize === "mini" ? "mini" : "medium";
    });

    sizeSelect.addEventListener("change", () => {
      chrome.storage.sync.set({ defaultPopupSize: sizeSelect.value });
    });
  }
});