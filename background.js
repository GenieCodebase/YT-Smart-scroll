/**
 * YT Smart scroll - Background Service Worker
 * Version: 1.0
 * Created by: Genie Codebase [GC]
 */

const FEEDBACK_URL = "https://github.com/GenieCodebase/YT-Smart-scroll/issues/new";

function registerUninstallFeedback() {
  if (chrome.runtime && typeof chrome.runtime.setUninstallURL === "function") {
    chrome.runtime.setUninstallURL(FEEDBACK_URL);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  registerUninstallFeedback();
});

registerUninstallFeedback();