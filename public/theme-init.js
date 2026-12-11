(function () {
  try {
    var pref = localStorage.getItem("flippyy-theme");
    if (pref !== "light" && pref !== "dark" && pref !== "system") {
      pref = "light";
    }
    var resolved =
      pref === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light"
        : pref;
    document.documentElement.dataset.theme = resolved;
    document.documentElement.classList.toggle("dark", resolved === "dark");
    document.documentElement.style.colorScheme = resolved;

    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var seen = sessionStorage.getItem("flippyy-splash-seen") === "1";
    document.documentElement.dataset.splash = seen || reduced ? "done" : "ready";
  } catch {
    // Ignore storage errors in restricted contexts.
  }
})();
