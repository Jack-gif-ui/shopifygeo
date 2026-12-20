// Optional storefront bridge. Install only after the store grants analytics consent.
// No network, local persistence, user identifiers or changes to link navigation.
(() => {
  const key = Symbol.for("shopifygeo.article.click");
  if (window[key]) return;
  function clicked(event) {
    if (event.button !== 0 || !(event.target instanceof Element)) return;
    const anchor = event.target.closest("a[href]");
    const article = location.pathname.replace(/\/$/, "");
    if (!anchor || !/\/blogs\/[^/]+\/[^/]+$/.test(article)) return;
    let dest;
    try {
      dest = new URL(anchor.href);
    } catch {
      return;
    }
    if (dest.origin !== location.origin || dest.username || dest.password)
      return;
    const product = dest.pathname
      .replace(/\/$/, "")
      .replace(/\/collections\/[^/]+\/products\//, "/products/");
    if (!/\/products\/[^/]+$/.test(product)) return;
    window.dispatchEvent(
      new CustomEvent("shopifygeo:article-click", {
        detail: {
          article: location.origin + article,
          product: location.origin + product,
        },
      }),
    );
  }
  document.addEventListener("click", clicked, true);
  window[key] = () => {
    document.removeEventListener("click", clicked, true);
    delete window[key];
  };
})();
