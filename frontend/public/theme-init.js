try {
  var t = localStorage.getItem("placeiq-theme");
  if (t === "dark" || (!t && window.matchMedia("(prefers-color-scheme: dark)").matches)) document.documentElement.classList.add("dark");
} catch (e) { /* storage blocked (private mode): fall back to the light theme */ }
