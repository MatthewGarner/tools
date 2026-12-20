// Saved notes can open this page from the offline cache. Forward the
// original fragment locally, including service inputs and review actions.
const target = document.querySelector("a").pathname;
location.replace(target + location.search + location.hash);
