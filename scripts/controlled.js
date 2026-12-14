// A static preview has no server to echo the script ID and category.
(() => {
  const params = new URL(
    document.currentScript.getAttribute("src"),
    document.baseURI
  ).searchParams;
  window.__cookiebench.scripts.push({
    at: performance.now(),
    category: params.get("category"),
    id: params.get("id"),
  });
})();
