/* The site's script.

   Shell mode (index.html, when scripts run): index.html stays loaded, with its fonts, styles and navigation, and
   shows every page in it. A page is data (assets/pages/<page>.js, read by the boot script in index.html's head or
   loaded here), made by the generator from the same elements as the page's own file. A page is shown in a view:
   a switch puts in the elements from its target to the bottom of the screen, and the rest of the page follows in
   slices after the first frame, until the view holds the page's whole article, laid out as the page's own file. A
   view left is kept, parked (content-visibility: hidden keeps its layout), so going back costs almost nothing; the
   pages a reader is likely to open next are prepared the same way while the reader reads. The address is
   index.html#<page>.html#<anchor or filter state>.

   Page mode (any other page, which the head sends to index.html unless it is opened with ?static or the browser
   lacks what the shell needs): the navigation, the page contents, the search, the drawer and the collection filters
   of the page as it stands. */
(() => {
  "use strict";
  const doc = document, html = doc.documentElement, body = doc.body;
  const SRD = window.SRD;
  const SHELL = !!(SRD && SRD.shell);
  const root = new URL("../", doc.currentScript.src);
  const now = () => performance.now();
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  };
  const narrow = matchMedia("(max-width: 999.98px)");
  const wide = matchMedia("(min-width: 1000px)");
  html.classList.add("browse-js");
  const script = (src) => new Promise((resolve, reject) => {
    const s = doc.createElement("script");
    s.src = new URL(src, root).href;
    s.onload = resolve;
    s.onerror = reject;
    doc.head.append(s);
  });

  // ---- the navigation: what the page opens, what the reader opened (kept per site in localStorage); in the shell,
  // also all that is open in the tab's session (sessionStorage), since a switch opens what its page needs and closes
  // nothing: only the reader closes a node ----
  const menu = doc.querySelector(".menu");
  const nav = doc.getElementById("sitenav");
  const navLinks = [...nav.querySelectorAll("a")];
  const navDetails = [...nav.querySelectorAll("details")];
  const navChapters = [...nav.querySelectorAll("li.chapter")];
  // The builds of all languages share one file:// origin, so the key names the site.
  const stateKey = "srd-nav:" + root.pathname;
  const nodeKey = (d) => d.previousElementSibling.href.slice(root.href.length);
  const opened = () => { try { return JSON.parse(store.get(stateKey)) || {}; } catch { return {}; } };
  const sessionKey = "srd-nav-open:" + root.pathname;
  const sessionOpen = () => { try { return new Set(JSON.parse(sessionStorage.getItem(sessionKey)) || []); } catch { return new Set(); } };
  const keepOpen = () => {
    try { sessionStorage.setItem(sessionKey, JSON.stringify(navDetails.filter((d) => d.open).map(nodeKey))); } catch {}
  };
  const nodes = new Map();
  {
    const stored = opened();
    navDetails.forEach((d) => {
      if (!SHELL && stored[nodeKey(d)] === true) d.open = true;
      nodes.set(d, d.open);
    });
  }
  // toggle also fires for the states set by the script; only a change the reader made is kept.
  nav.addEventListener("toggle", (e) => {
    const d = e.target;
    if (!nodes.has(d) || nodes.get(d) === d.open) return;
    nodes.set(d, d.open);
    const state = opened();
    if (d.open) state[nodeKey(d)] = true;
    else delete state[nodeKey(d)];
    store.set(stateKey, JSON.stringify(state));
    if (SHELL) keepOpen();
  }, true);
  let here = [], current = null, navActive = null, first = null;
  // The link the reader sees for a link of the navigation: itself, or the entry whose closed node folds it.
  const seen = (a) => {
    let folded = null;
    for (let d = a.closest("details"); d; d = d.parentElement.closest("details")) if (!d.open) folded = d;
    return folded ? folded.previousElementSibling : a;
  };
  const shown = (a) => a && a.getClientRects().length > 0;
  // Scrolls a pane, never the page: the link a fraction of the way down, or without one just into view.
  const reveal = (pane, link, fraction) => {
    if (!shown(link)) return;
    const box = pane.getBoundingClientRect(), r = link.getBoundingClientRect();
    if (fraction) pane.scrollTop += r.top - box.top - box.height * fraction;
    else if (r.top < box.top) pane.scrollTop += r.top - box.top;
    else if (r.bottom > box.bottom) pane.scrollTop += r.bottom - box.bottom;
  };
  // A page of one initial starts at its own first entry, not at its letter in the grid at the top of the chapter.
  const startAt = (fragment) => {
    first = here.find((a) => a.hash === "#" + fragment) || (current && current.closest(".letters") && here[0]) || current;
    if (first) reveal(nav, seen(first), 1 / 3);
  };
  const markHere = (links) => {
    here.forEach((a) => a.classList.remove("here"));
    here = links;
    here.forEach((a) => a.classList.add("here"));
  };

  const setDrawer = (open, returnFocus) => {
    if (open && SHELL) flushNav();
    body.classList.toggle("drawer-open", open);
    menu.setAttribute("aria-expanded", String(open));
    if (open) {
      const link = [navActive, first && seen(first)].find(shown) || nav.querySelector("a");
      link.focus({ preventScroll: true });
      reveal(nav, link, 1 / 3);
    } else if (returnFocus) menu.focus();
  };
  menu.addEventListener("click", () => setDrawer(!body.classList.contains("drawer-open"), true));
  doc.querySelector(".scrim").addEventListener("click", () => setDrawer(false, true));
  nav.addEventListener("click", (e) => { if (narrow.matches && e.target.closest("a")) setDrawer(false); });
  narrow.addEventListener("change", () => setDrawer(false));

  // ---- search: the index is loaded when the box takes the focus, or while the reader reads ----
  const input = doc.getElementById("search-input");
  const list = doc.getElementById("search-results");
  const box = input.closest(".search");
  const toggle = doc.querySelector(".search-toggle");
  let searchLoad = null, items = null, hits = [], active = -1;
  const searchIndex = () => searchLoad || (searchLoad = window.SRD_SEARCH ? Promise.resolve() : script("assets/search-index.js"));
  const setSearch = (open) => {
    body.classList.toggle("search-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    if (open) input.focus();
  };
  toggle.addEventListener("click", () => setSearch(true));
  const sfold = (s) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  const kindOrder = ["chapter", "page", "statblock", "spell", "item", "section", "sidebar"];
  const rank = (text, q) => !text ? 9 : text === q ? 0 : text.startsWith(q) ? 1 : text.includes(" " + q) ? 2 : text.includes(q) ? 3 : 9;
  const search = (query) => {
    const q = sfold(query);
    if (!q) return [];
    return items
      .map((item) => [Math.min(rank(item.a, q), rank(item.b, q)), kindOrder.indexOf(item.kind), item.i, item])
      .filter(([score]) => score < 9)
      .sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2])
      .slice(0, 30)
      .map((x) => x[3]);
  };
  const span = (cls, text, lang) => {
    const el = doc.createElement("span");
    el.className = cls;
    el.textContent = text;
    if (lang) el.lang = lang;
    return el;
  };
  const showHits = (open) => {
    box.classList.toggle("open", open);
    input.setAttribute("aria-expanded", String(open));
  };
  const select = (n) => {
    const options = list.querySelectorAll(".hit");
    active = options.length ? (n + options.length) % options.length : -1;
    options.forEach((o, i) => o.setAttribute("aria-selected", String(i === active)));
    if (active >= 0) {
      input.setAttribute("aria-activedescendant", options[active].id);
      options[active].scrollIntoView({ block: "nearest" });
    } else input.removeAttribute("aria-activedescendant");
  };
  const update = () => {
    if (!items) {
      if (!window.SRD_SEARCH) { searchIndex().then(update, () => {}); return; }
      items = window.SRD_SEARCH.items.map(([name, english, url, kind, context], i) =>
        ({ name, english, url, kind, context, i, a: sfold(name), b: sfold(english) }));
    }
    const data = window.SRD_SEARCH;
    hits = search(input.value);
    list.replaceChildren();
    active = -1;
    input.removeAttribute("aria-activedescendant");
    if (!sfold(input.value)) return showHits(false);
    if (!hits.length) list.append(span("hit-empty", data.labels.empty));
    hits.forEach((hit, i) => {
      const a = doc.createElement("a");
      a.className = "hit";
      a.id = `hit-${i}`;
      a.href = new URL(hit.url, root).href;
      a.setAttribute("role", "option");
      a.setAttribute("aria-selected", "false");
      a.tabIndex = -1;
      a.append(span("hit-name", hit.name));
      if (hit.english) a.append(span("hit-en", hit.english, "en"));
      a.append(span("hit-meta", [data.labels.kinds[hit.kind], hit.context].filter(Boolean).join(" \u00b7 ")));
      list.append(a);
    });
    showHits(true);
    if (SHELL && hits.length) intend(routeOf(new URL(hits[0].url, root).href));
  };
  const choose = (n) => {
    const option = list.querySelectorAll(".hit")[n];
    if (!option) return;
    showHits(false);
    const r = SHELL && routeOf(option.href);
    if (r) go(r, "push");
    else location.href = option.href;
  };
  input.addEventListener("input", update);
  input.addEventListener("focus", () => { searchIndex().catch(() => {}); if (sfold(input.value)) update(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!box.classList.contains("open")) update();
      select(active + (e.key === "ArrowDown" ? 1 : -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (!items) { searchIndex().then(() => { update(); choose(Math.max(active, 0)); }, () => {}); return; }
      if (!hits.length) update();
      choose(Math.max(active, 0));
    } else if (e.key === "Escape") {
      if (box.classList.contains("open")) showHits(false);
      else if (body.classList.contains("search-open")) {
        setSearch(false);
        toggle.focus();
      } else input.value = "";
    }
  });
  list.addEventListener("click", () => showHits(false));
  doc.addEventListener("pointerdown", (e) => { if (!box.contains(e.target)) showHits(false); });
  box.addEventListener("focusout", (e) => {
    if (box.contains(e.relatedTarget)) return;
    showHits(false);
    if (e.relatedTarget !== toggle) setSearch(false);
  });
  doc.addEventListener("keydown", (e) => {
    const typing = e.target.closest("input, textarea, select, [contenteditable]");
    if (e.key === "Escape" && body.classList.contains("drawer-open")) setDrawer(false, true);
    else if (!typing && (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k"))) {
      e.preventDefault();
      setSearch(true);
      input.select();
    }
  });

  // ---- wide tables fade at the edge that has more ----
  const fade = (wrap) => {
    const scrolls = wrap.scrollWidth > wrap.clientWidth + 1;
    wrap.classList.toggle("scrolls", scrolls);
    wrap.classList.toggle("at-end", scrolls && wrap.scrollLeft + wrap.clientWidth >= wrap.scrollWidth - 1);
  };
  const sizes = new ResizeObserver((entries) => entries.forEach((entry) => fade(entry.target)));
  doc.addEventListener("scroll", (e) => {
    if (e.target.classList && e.target.classList.contains("t-wrap")) fade(e.target);
  }, { capture: true, passive: true });
  const tables = (el) => {
    if (el.classList.contains("t-wrap")) sizes.observe(el);
    else if (el.firstElementChild) el.querySelectorAll(".t-wrap").forEach((t) => sizes.observe(t));
  };

  // ---- the page contents and the navigation follow the reading position ----
  let line = 0;
  const measureLine = () => { line = parseFloat(getComputedStyle(html).scrollPaddingTop) + 1; };
  measureLine();
  addEventListener("resize", measureLine);
  let toc = null, tocLinks = [], tocIds = [], navIds = [], frame = 0;
  // above(id): whether the element of the id is at or above the reading line (set by the mode).
  let above = () => false;
  const idOf = (a) => { try { return decodeURIComponent(a.hash.slice(1)); } catch { return a.hash.slice(1); } };
  const at = (ids) => { let found = -1; for (let i = 0; i < ids.length; i++) if (above(ids[i])) found = i; return found; };
  const spy = () => {
    const t = at(tocIds);
    tocLinks.forEach((a, i) => a.classList.toggle("active", i === t));
    if (toc && tocLinks[t]) reveal(toc, tocLinks[t]);
    const reading = here[at(navIds)];
    const link = reading ? seen(reading) : null;
    if (link !== navActive) {
      if (navActive) navActive.classList.remove("active");
      if (link) link.classList.add("active");
      navActive = link;
      reveal(nav, link);
    }
  };

  // ---- the filters of a collection page: chips, flags and ranges; the state is written in the fragment ----
  const fold = (s) => s.normalize("NFKC").toLowerCase().replace(/[\u00b0\u02c9]/g, "").replace(/\s+/g, " ").trim();
  const pressed = (b) => b.getAttribute("aria-pressed") === "true";
  const press = (b, on) => b.setAttribute("aria-pressed", String(on));
  // A filter: its key in the hash, value() as written there ("" when open), set(value), which drops what it does not
  // know, count() for the badge and matcher(), a test of a card or null when open.
  const filters = {
    chips(el) {
      const buttons = [...el.querySelectorAll(".chip")];
      const chosen = () => buttons.filter(pressed);
      return {
        value: () => chosen().map((b) => b.dataset.value).join(","),
        set: (value) => {
          const wanted = value.split(",");
          buttons.forEach((b) => press(b, wanted.includes(b.dataset.value)));
        },
        count: () => chosen().length,
        matcher: () => {
          const tags = chosen().flatMap((b) => b.dataset.tags.split(" "));
          return tags.length ? (card) => tags.some((tag) => card.tags.has(tag)) : null;
        },
        click: (b) => press(b, !pressed(b)),
      };
    },
    flag(el) {
      const buttons = [...el.querySelectorAll(".chip")];
      const value = () => buttons.find(pressed).dataset.value;
      const set = (wanted) => {
        const match = buttons.find((b) => b.dataset.value === wanted) || buttons[0];
        buttons.forEach((b) => press(b, b === match));
      };
      return {
        value, set,
        count: () => (value() ? 1 : 0),
        matcher: () => {
          const has = value() === "yes";
          return value() ? (card) => card.tags.has(el.dataset.tag) === has : null;
        },
        click: (b) => set(pressed(b) ? "" : b.dataset.value),
      };
    },
    range(el) {
      const min = el.querySelector('[data-bound="min"]');
      const max = el.querySelector('[data-bound="max"]');
      const last = max.options.length - 1;
      const full = () => min.selectedIndex === 0 && max.selectedIndex === last;
      const number = (sel) => Number(sel.selectedOptions[0].dataset.number);
      const index = (sel, token, otherwise) => {
        const found = [...sel.options].findIndex((o) => o.value === token);
        return found < 0 ? otherwise : found;
      };
      const key = el.dataset.group;
      return {
        value: () => (full() ? "" : `${min.value}-${max.value}`),
        set: (value) => {
          const [low, high] = value.split("-");
          min.selectedIndex = index(min, low, 0);
          max.selectedIndex = Math.max(index(max, high, last), min.selectedIndex);
        },
        count: () => (full() ? 0 : 1),
        matcher: () => {
          if (full()) return null;
          const low = number(min), high = number(max);
          return (card) => {
            const n = card.data[key];
            return n !== undefined && low <= Number(n) && Number(n) <= high;
          };
        },
        change: (sel) => {
          if (min.selectedIndex > max.selectedIndex) (sel === min ? max : min).selectedIndex = sel.selectedIndex;
        },
      };
    },
  };
  const collator = new Intl.Collator(html.lang);
  // The controls of one collection page (inside the element el), over its cards ({i, tags, data, name, names}).
  // show(order) shows the cards of order, an array of card indices; commit(hash, push) writes the address.
  const browser = (el, aside, cards, show, commit) => {
    const panel = el.querySelector("#browse-filters");
    const drawer = el.querySelector(".filters-fold");
    const badge = drawer.querySelector(".filters-count");
    const query = el.querySelector("#browse-q");
    const sort = el.querySelector("#browse-sort");
    const count = el.querySelector("#browse-count");
    const reset = el.querySelector("#browse-reset");
    const controls = new Map([...panel.querySelectorAll("[data-group]")].map((g) =>
      [g, { key: g.dataset.group, ...filters[g.dataset.type || "flag"](g) }]));
    const orders = {};
    const orderOf = (key) => {
      if (orders[key]) return orders[key];
      const number = (c) => Number(c.data[key] ?? Infinity);
      const by = !key ? () => 0 : key === "zh" ? (a, b) => collator.compare(a.name, b.name) : (a, b) => number(a) - number(b);
      // Two cards without the number give NaN, which falls through to the load order like a tie.
      return (orders[key] = [...cards].sort((a, b) => by(a, b) || a.i - b.i).map((c) => c.i));
    };
    const read = () => [...[...controls.values()].map((c) => [c.key, c.value()]), ["q", encodeURIComponent(query.value.trim())], ["sort", sort.value]]
      .filter(([, value]) => value).map((pair) => pair.join("=")).join("&");
    const write = (hash) => {
      const given = new Map(hash.replace(/^#/, "").split("&").map((part) => part.split(/=(.*)/s)));
      controls.forEach((c) => c.set(given.get(c.key) || ""));
      try { query.value = decodeURIComponent(given.get("q") || ""); } catch { query.value = ""; }
      sort.value = given.get("sort") || "";
      if (sort.selectedIndex < 0) sort.value = "";
    };
    const render = () => {
      const tests = [...controls.values()].map((c) => c.matcher()).filter(Boolean);
      const needle = fold(query.value);
      const order = orderOf(sort.value).filter((i) => {
        const c = cards[i];
        return tests.every((test) => test(c)) && c.names.some((name) => name.includes(needle));
      });
      count.textContent = count.dataset.template.replace("{shown}", order.length).replace("{total}", cards.length);
      badge.textContent = [...controls.values()].reduce((sum, c) => sum + c.count(), 0) || "";
      reset.disabled = !read();
      show(order, orderOf(sort.value));
    };
    const change = (push) => { commit(read(), push); render(); };
    panel.addEventListener("click", (e) => {
      const chip = e.target.closest(".chip");
      if (!chip) return;
      controls.get(chip.closest("[data-group]")).click(chip);
      change(true);
    });
    panel.addEventListener("change", (e) => {
      controls.get(e.target.closest("[data-group]")).change(e.target);
      change(true);
    });
    query.addEventListener("input", () => change(false));
    sort.addEventListener("change", () => change(true));
    reset.addEventListener("click", () => { write(""); change(true); });
    const place = () => (wide.matches ? aside : drawer).append(panel);
    place();
    return { place, restore: (hash) => { write(hash); render(); }, read };
  };

  if (!SHELL) {
    pageMode();
    return;
  }

  // =============================================== page mode ======================================================
  function pageMode() {
    current = nav.querySelector("[aria-current]");
    const links = [...nav.querySelectorAll('a[href^="#"]')];
    markHere(links);
    startAt(location.hash.slice(1));
    toc = doc.querySelector(".toc");
    tocLinks = toc ? [...toc.querySelectorAll("a")] : [];
    tocIds = tocLinks.map(idOf);
    navIds = here.map(idOf);
    above = (id) => {
      const el = doc.getElementById(id);
      return !!el && el.getBoundingClientRect().top <= line;
    };
    if (tocLinks.length || here.length) {
      addEventListener("scroll", () => { frame ||= requestAnimationFrame(() => { frame = 0; spy(); }); }, { passive: true });
      nav.addEventListener("toggle", () => { frame ||= requestAnimationFrame(() => { frame = 0; spy(); }); }, true);
      spy();
    }
    doc.querySelectorAll(".t-wrap").forEach(tables);
    const ul = doc.querySelector(".results");
    if (ul) {
      const lis = [...ul.children];
      const text = (li, cls) => li.querySelector(cls)?.textContent ?? "";
      const cards = lis.map((li, i) => ({
        i, li, tags: new Set(li.dataset.tags.split(" ")), data: { ...li.dataset },
        name: text(li, ".result-name").replace(/[\u00b0\u02c9]/g, ""),
        names: [fold(text(li, ".result-name")), fold(text(li, ".result-en"))],
      }));
      let sorted = null;
      // As the page was built, but for the cards hidden; the list is put in a new order only when the sort changes.
      const show = (wanted, full) => {
        const set = new Set(wanted);
        cards.forEach((c) => { c.li.hidden = !set.has(c.i); });
        if (sorted === null && full.every((i, k) => i === k)) sorted = full;
        if (full !== sorted) {
          ul.append(...full.map((i) => cards[i].li));
          sorted = full;
        }
      };
      const commit = (hash, push) => {
        if (hash !== location.hash.slice(1)) history[push ? "pushState" : "replaceState"](null, "", hash ? `#${hash}` : location.pathname + location.search);
      };
      const b = browser(doc.querySelector(".doc"), doc.querySelector(".filters-col"), cards, show, commit);
      const restore = () => b.restore(location.hash);
      addEventListener("popstate", restore);
      addEventListener("hashchange", restore);
      // A page taken from the back-forward cache, or a form the browser refilled, shows the state of its address again.
      addEventListener("pageshow", restore);
      wide.addEventListener("change", b.place);
      restore();
    }
    const idle = () => searchIndex().catch(() => {});
    if (doc.readyState === "complete") setTimeout(idle, 0);
    else addEventListener("load", idle, { once: true });
  }

  // =============================================== shell mode =====================================================
  history.scrollRestoration = "manual";
  const main = doc.getElementById("main");
  const footer = main.querySelector(".site-footer");
  const announce = doc.createElement("div");
  announce.className = "announce";
  announce.setAttribute("aria-live", "polite");
  body.append(announce);
  main.tabIndex = -1;

  // ---- data: one script per page, loaded on demand and, after the first view, ahead of need ----
  const pending = new Map();
  const load = (key) => {
    if (SRD.pages[key]) return Promise.resolve();
    if (!pending.has(key)) pending.set(key, script(`assets/pages/${key}.js`));
    return pending.get(key);
  };
  const routeOf = (href) => {
    if (!href || !href.startsWith(root.href)) return null;
    const rest = href.slice(root.href.length), i = rest.indexOf("#");
    const path = (i < 0 ? rest : rest.slice(0, i)) || "index.html", frag = i < 0 ? "" : rest.slice(i + 1);
    if (path === "index.html" && frag) return SRD.route("#" + frag);
    const key = path.endsWith(".html") ? path.slice(0, -5) : null;
    return key !== null && SRD.known.has(key) ? { key, frag } : null;
  };

  // ---- the navigation as each page has it: its open entries, its current link and chapter ----
  const hereOf = new Map();
  navLinks.forEach((a) => {
    const h = a.getAttribute("href"), i = h.indexOf("#");
    if (i <= 0) return;
    const p = h.slice(0, i - 5);
    if (!hereOf.has(p)) hereOf.set(p, []);
    hereOf.get(p).push(a);
  });
  const byHref = new Map();
  navLinks.forEach((a) => { if (!byHref.has(a.getAttribute("href"))) byHref.set(a.getAttribute("href"), a); });
  let chapter = null, navTodo = null;
  // A switch opens what the page needs (its chapter, its own entry), what the reader opened and what is open in the
  // session, and closes nothing.
  const setNav = (key, d, fragment) => {
    const stored = opened(), want = new Set(d.nav.open), kept = sessionOpen();
    navDetails.forEach((el) => {
      const open = el.open || want.has(el.previousElementSibling.getAttribute("href")) || stored[nodeKey(el)] === true
        || kept.has(nodeKey(el));
      if (el.open !== open) el.open = open;
      nodes.set(el, open);
    });
    keepOpen();
    if (current) current.removeAttribute("aria-current");
    current = byHref.get(`${key}.html`) || null;
    if (current) current.setAttribute("aria-current", "page");
    if (chapter) chapter.classList.remove("current");
    chapter = d.nav.chap >= 0 ? navChapters[d.nav.chap] : null;
    if (chapter) chapter.classList.add("current");
    markHere(hereOf.get(key) || []);
    if (navActive) navActive.classList.remove("active");
    navActive = null;
    startAt(fragment);
  };
  // While the drawer is closed on a narrow screen the navigation is not seen: it is brought up to date after the
  // switch's first frame, or when the drawer opens.
  const flushNav = () => {
    if (!navTodo) return;
    const [key, d, fragment] = navTodo;
    navTodo = null;
    setNav(key, d, fragment);
    navIds = here.map(idOf);
    spy();
  };
  const navHidden = () => narrow.matches && !body.classList.contains("drawer-open");
  // A node of the navigation opened for the first time is laid out then (tens of ms on a slow phone); a closed node
  // keeps its layout, so each is opened and closed once while the reader reads, a few per task.
  const warmNav = async () => {
    let t0 = now();
    for (const d of navDetails) {
      if (d.open) continue;
      if (now() - t0 > 8) { await pause(0); await quiet(); t0 = now(); }
      const up = [];
      for (let a = d.parentElement.closest("details"); a; a = a.parentElement.closest("details")) if (!a.open) up.push(a);
      up.forEach((a) => { a.open = true; });
      d.open = true;
      nav.offsetHeight;
      d.open = false;
      up.forEach((a) => { a.open = false; });
    }
  };

  // Scroll anchoring (Chromium, Firefox) keeps the text read still when elements above it come in or are laid out,
  // also those a browser lays out itself as they near the viewport; without it (Safari) the shell scrolls by what
  // the text moved.
  const anchored = CSS.supports("overflow-anchor", "auto");
  // Where the shell last left the page's scroll offset (after it scrolled, or laid out what scroll anchoring adjusts
  // for), and whether the reader has scrolled since the last switch: a scroll event that finds the offset elsewhere
  // is the reader's (wheel, touch, keys or the scroll bar alike).
  let shellY = 0, reading = false;
  const mark = () => { shellY = scrollY; };

  // ---- heights of elements not laid out yet ----
  const est = { cpl: 40, lh: 26.4, wide: true };
  const calibrate = (w) => {
    est.cpl = Math.max(8, (w || 640) / 16);
    est.wide = !narrow.matches;
  };
  const estimate = (d, i) => {
    const [c, lines, kind] = d.h[i];
    if (kind === 4) return est.wide ? 0 : 52;
    if (kind === 1) return 48 + lines * 33;
    if (kind === 2) return 44 + Math.ceil(c / (est.cpl * 0.75)) * 34;
    return Math.max(lines, Math.ceil(c / est.cpl) + lines * 0.35) * est.lh + 14;
  };

  // ---- the window over a list of elements: [k0, k1) are children of el, the rest stood for by two spacers ----
  // A block put in below the reader by the fill is only parsed at first: data-vf with content-visibility: auto at its
  // estimated height keeps it out of layout until it nears the viewport or the settling reaches it.
  class Win {
    constructor(v, el, n, source, hint, parts) {
      Object.assign(this, { v, el, n, source, hint, parts });
      this.h = new Float32Array(n);
      this.k0 = this.k1 = 0;
      this.carry = 0;
      this.lazy = false;
      this.cut = new Map();   // element -> how many of its children are in (a big element shown in part)
    }
    hgt(i) { return this.h[i] || this.hint(i); }
    sum(a, b) { let s = 0; for (let i = a; i < b; i++) s += this.hgt(i); return s; }
    spacers() {
      this.el.style.setProperty("--vt", this.sum(0, this.k0) + "px");
      this.el.style.setProperty("--vb", this.sum(this.k1, this.n) + "px");
    }
    text(a, b) {
      let s = "";
      for (let i = a; i < b; i++) s += this.cut.has(i) ? this.parts.head(i, this.cut.get(i)) : this.source(i, this.lazy);
      return s;
    }
    child(i) { return this.el.children[i - this.k0]; }
    done() { return this.k0 === 0 && this.k1 === this.n; }
    upto(i, px) { let s = 0; while (i < this.n && s < px) s += this.hgt(i++); return i; }
    downto(i, px) { let s = 0; while (i > 0 && s < px) s += this.hgt(--i); return i; }
    added(a, b) {
      for (let i = a; i < b; i++) {
        const el = this.child(i);
        if (this.lazy) {
          el.setAttribute("data-vf", "");
          el.style.containIntrinsicSize = `auto ${Math.round(this.hgt(i))}px`;
        } else tables(el);
      }
    }
    reset(a, b) {
      for (const i of [...this.cut.keys()]) if (i < a || i >= b) this.cut.delete(i);
      this.el.textContent = "";
      this.k0 = a;
      this.k1 = Math.max(a, Math.min(b, this.n));
      if (this.k1 > a) this.el.insertAdjacentHTML("beforeend", this.text(a, this.k1));
      this.spacers();
      this.added(a, this.k1);
    }
    append(b) {
      b = Math.min(b, this.n);
      if (b <= this.k1) return;
      const a = this.k1;
      this.el.insertAdjacentHTML("beforeend", this.text(a, b));
      this.k1 = b;
      this.spacers();
      this.added(a, b);
    }
    // Elements put in above the reader keep the reader's text where it is on the screen.
    prepend(a) {
      a = Math.max(0, a);
      if (a >= this.k0) return;
      const keep = this.v === cur ? this.anchor() : null, y = keep ? keep.getBoundingClientRect().top : 0, y0 = scrollY;
      const b = this.k0;
      this.el.insertAdjacentHTML("afterbegin", this.text(a, b));
      this.k0 = a;
      this.spacers();
      this.added(a, b);
      if (keep) this.hold(keep, y, y0);
    }
    // Scrolls by what an element moved; the scroll offset may be rounded, and what it did not take is carried. What
    // the offset moved from y0 (by this, or by the browser's scroll anchoring) is the shell's doing.
    hold(keep, y, y0) {
      if (!anchored) {
        const want = keep.getBoundingClientRect().top - y + this.carry, was = scrollY;
        if (Math.abs(want) >= 0.5) scrollBy(0, want);
        this.carry = Math.max(-1, Math.min(1, want - (scrollY - was)));
      }
      shellY += scrollY - y0;
    }
    // The index of the first child whose bottom is below the reading line: the text held still when elements above
    // it change, and the place kept for back, forward and reload.
    anchorIndex() {
      const kids = this.el.children;
      let lo = 0, hi = kids.length - 1;
      if (hi < 0) return -1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (kids[mid].getBoundingClientRect().bottom > line) hi = mid;
        else lo = mid + 1;
      }
      return lo;
    }
    anchor() { const j = this.anchorIndex(); return j < 0 ? null : this.el.children[j]; }
    measure(a, b) {
      a = Math.max(a, this.k0);
      b = Math.min(b, this.k1);
      if (a >= b) return;
      const kids = this.el.children;
      let prev = kids[a - this.k0].getBoundingClientRect().top;
      for (let i = a; i < b; i++) {
        const next = i + 1 < this.k1 ? kids[i + 1 - this.k0].getBoundingClientRect().top : kids[i - this.k0].getBoundingClientRect().bottom;
        if (!this.cut.has(i)) this.h[i] = Math.max(1, next - prev);
        prev = next;
      }
    }
    // A big element crossing the bottom of the first screen is put in with its first children only; the rest
    // follows when it is needed (scrolling, the fill, a jump, print).
    complete(i) {
      const c = this.cut.get(i);
      if (c === undefined) return;
      this.cut.delete(i);
      const el = i >= this.k0 && i < this.k1 ? this.child(i) : null;
      if (!el) return;
      el.insertAdjacentHTML("beforeend", this.parts.rest(i, c));
      tables(el);
    }
    completeAll() { for (const i of [...this.cut.keys()]) this.complete(i); }
    grow(i, bytes) {
      const c = this.cut.get(i), kids = this.parts.kids(i);
      let e = c, got = 0;
      while (e < kids.length && got < bytes) got += kids[e++].length;
      if (e >= kids.length) return this.complete(i);
      this.child(i).insertAdjacentHTML("beforeend", kids.slice(c, e).join("\n"));
      this.cut.set(i, e);
    }
    // Makes the viewport (and over px below it, above px above it) real; a viewport far inside a spacer starts a new
    // window there.
    cover(over, above = over) {
      if (this.done() && !this.cut.size) return;
      if (!this.el.firstElementChild) return;
      const top = this.el.firstElementChild.getBoundingClientRect().top;
      const bottom = this.el.lastElementChild.getBoundingClientRect().bottom;
      if (top > innerHeight * 2 || bottom < -innerHeight) this.rewindow();
      const step = Math.max(120, innerHeight / 4);
      // An element shown in part grows by what the viewport needs, not all at once (a long table would be one long
      // layout).
      for (const i of [...this.cut.keys()]) {
        for (let g = 0; g < 30 && this.cut.has(i); g++) {
          const el = this.child(i);
          if (!el || el.getBoundingClientRect().bottom >= innerHeight + over) break;
          this.grow(i, 3000);
        }
      }
      for (let g = 0; g < 60 && this.k1 < this.n; g++) {
        if (this.el.lastElementChild.getBoundingClientRect().bottom >= innerHeight + over) break;
        const a = this.k1;
        this.append(this.upto(this.k1, step));
        this.measure(a, this.k1);
      }
      for (let g = 0; g < 60 && this.k0 > 0 && this.el.firstElementChild.getBoundingClientRect().top > -above; g++) {
        const b = this.k0;
        this.prepend(this.downto(this.k0, step));
        this.measure(this.k0, b);
      }
      this.spacers();
    }
    rewindow() {
      const y0 = this.el.getBoundingClientRect().top;
      let i = 0, s = 0;
      while (i < this.n - 1 && y0 + s + this.hgt(i) < 0) s += this.hgt(i++);
      this.reset(i, this.upto(i, innerHeight * 1.5));
    }
  }

  // ---- views: one per page shown or prepared; every view kept but the shown one is parked ----
  // A view kept costs memory (about 1 MB on average, 4 MB for a collection page with its card texts). Kept are the
  // pages shown, up to a limit from the generator, the one shown longest ago going first; the pages planned (see
  // planned) until they are shown; and up to AHEAD others, made for a link pressed, hovered or focused. A view made
  // ahead never takes the place of a page shown or planned, so that no view is made over and over.
  const LIMIT = matchMedia("(max-width: 999.98px), (pointer: coarse)").matches ? SRD.limits[1] : SRD.limits[0];
  const AHEAD = 8;
  const views = new Map();
  let cur = null, clock = 0, line0 = 0, intent = null;
  const fromHtml = (text) => {
    const t = doc.createElement("template");
    t.innerHTML = text;
    return t.content.firstElementChild;
  };
  // The element of an id in a view: through the data's table of the element holding it, never document-wide, since
  // kept views repeat ids.
  const find = (v, id) => {
    if (!id) return null;
    if (v.d.cards) return v.article.querySelector(`#${CSS.escape(id)}`);
    const b = v.d.ids[id];
    if (b === undefined || b < v.win.k0 || b >= v.win.k1) return null;
    const blk = v.win.child(b);
    if (!blk) return null;
    if (v.win.cut.has(b) && blk.id !== id && !blk.querySelector(`#${CSS.escape(id)}`)) v.win.complete(b);
    return blk.id === id ? blk : blk.querySelector(`#${CSS.escape(id)}`);
  };
  const partsOf = (d) => ({
    head: (i, c) => [d.sp[i][0], ...d.sp[i][1].slice(0, c), d.sp[i][2]].join("\n"),
    rest: (i, c) => d.sp[i][1].slice(c).join("\n"),
    kids: (i) => d.sp[i][1],
  });
  const share = ([, kids], fraction) => {
    const total = kids.reduce((t, k) => t + k.length, 0);
    let c = 0, got = 0;
    while (c < kids.length && got < total * fraction) got += kids[c++].length;
    return Math.max(1, Math.min(kids.length, c));
  };
  // The window starts one element above its target when the target's look depends on the one before it (a
  // paragraph's indent); a heading or a section starts on its own, the element above being off screen anyway.
  const startOf = (d, b) => (b > 0 && d.h[b][2] === 0 ? b - 1 : b);
  // An element of the page as a whole, a big one joined from its parts when first asked for (joining them all when a
  // view is made would build megabytes of strings at the click).
  const unit = (d, i) => d.u[i] || (d.sp[i] ? (d.u[i] = d.sp[i][0] + "\n" + d.sp[i][1].join("\n") + "\n" + d.sp[i][2]) : "");

  const make = (key) => {
    const d = SRD.pages[key];
    const el = doc.createElement("div");
    el.className = "sv parked";
    const article = doc.createElement("article");
    article.className = "doc";
    el.append(article);
    if (d.pg) el.append(fromHtml(d.pg));
    main.insertBefore(el, footer);
    const v = { key, d, el, article, aside: d.a ? fromHtml(d.a) : null, used: ++clock, frag: "", restored: false };
    if (d.cards) {
      article.innerHTML = d.u.map((u, i) => unit(d, i)).join("\n") + '\n<ul class="results"></ul>';
      v.ul = article.lastElementChild;
      cards(v);
    } else {
      v.win = new Win(v, article, d.u.length, (i) => unit(d, i), (i) => estimate(d, i), partsOf(d));
    }
    v.tocLinks = v.aside && v.aside.classList.contains("toc") ? [...v.aside.querySelectorAll("a")] : [];
    views.set(key, v);
    return v;
  };
  // A view dropped stays parked until it is taken out, in slices, once the shown view is filled in: its cards, the
  // elements of its article, then the rest, so that no removal takes a whole page at once.
  const dropped = [];
  const evict = (v) => {
    views.delete(v.key);
    if (intent === v.key) intent = null;
    dropped.push([v.ul, v.article, v.el]);
    if (v.aside) v.aside.remove();
  };
  const reap = (t0) => {
    while (dropped.length && now() - t0 < BUDGET) {
      const box = dropped[0].find((el) => el && el.lastChild);
      if (box) box.lastChild.remove();
      else dropped.shift()[2].remove();
    }
    return dropped.length > 0;
  };
  // Beyond the limit of their kind, the views used longest ago go: of the pages shown, and of those made ahead.
  const trim = () => {
    const visited = [], ahead = [];
    for (const v of views.values()) {
      if (v === cur) continue;
      if (v.seen) visited.push(v);
      else if (!(plan && plan.includes(v.key))) ahead.push(v);
    }
    for (const [list, keep] of [[visited, LIMIT - 1], [ahead, AHEAD]]) {
      list.sort((a, b) => a.used - b.used);
      list.slice(0, Math.max(0, list.length - keep)).forEach(evict);
    }
  };

  // The window of a view at an element: the elements from it down to the bottom of the screen, by estimate; a big
  // one that crosses the bottom by far comes in part.
  const windowAt = (v, b) => {
    const d = v.d, w = v.win, n = d.u.length;
    let e = b, px = 0;
    const room = innerHeight - line;
    while (e < n && px < room) {
      const h = w.hgt(e);
      if (d.sp[e] && px + h > room * 1.5) { w.cut.set(e, share(d.sp[e], ((room - px) / h) * 1.5)); e++; break; }
      px += h;
      e++;
    }
    w.reset(startOf(d, b), Math.max(b + 1, e));
  };
  // Where a view opens: a kept place, the element of the fragment, or the top.
  const place = (v, frag, pos) => {
    if (v.d.cards) return placeCards(v, frag, pos);
    const w = v.win, n = v.d.u.length;
    let b = 0, target = null;
    if (pos && pos.y !== 0) b = Math.min(pos.b, n - 1);
    else if (frag && v.d.ids[frag] !== undefined) { b = v.d.ids[frag]; target = frag; }
    if (!w.k1 || b < w.k0 || b >= w.k1) windowAt(v, b);
    if (pos) scrollTo(0, pos.y === 0 ? 0 : scrollY + w.child(b).getBoundingClientRect().top - pos.off);
    else if (target) {
      settle(w.child(b));
      settleAbove(v, b);
      const el = find(v, target);
      scrollTo(0, scrollY + el.getBoundingClientRect().top - (line - 1));
    } else scrollTo(0, 0);
    w.cover(0);
    w.measure(w.k0, w.k1);
    w.spacers();
    v.frag = target || "";
    mark();
  };

  const swapAside = (v) => {
    const old = doc.querySelector(".layout > aside");
    const next = v.aside;
    if (old === next) return;
    if (old) old.remove();
    if (next) main.after(next);
    toc = next && next.classList.contains("toc") ? next : null;
    if (next) next.scrollTop = 0;
  };

  // Shows a view, parking the one shown.
  const show = (v, frag, pos) => {
    stopFill();
    // the width of the text, read while the layout is still clean (every view's is the same)
    const width = (cur || v).article.clientWidth;
    if (cur && cur !== v) cur.el.classList.add("parked");
    v.el.classList.remove("parked");
    v.used = ++clock;
    v.seen = true;
    cur = v;
    trim();
    doc.title = v.d.t;
    for (const cls of ["home", "browse"]) body.classList.toggle(cls, v.d.b.split(" ").includes(cls));
    swapAside(v);
    calibrate(width);
    place(v, frag, pos);
    tocLinks = v.tocLinks;
    tocIds = tocLinks.map(idOf);
    navTodo = [v.key, v.d, v.frag];
    if (navHidden()) {
      markHere([]);
      navIds = [];
      requestAnimationFrame(() => setTimeout(flushNav, 0));
    } else flushNav();
    spy();
  };

  above = (id) => {
    const v = cur;
    if (!v || v.d.cards) return false;
    const b = v.d.ids[id];
    if (b === undefined) return false;
    const w = v.win;
    if (b < w.k0) return true;
    if (b >= w.k1) return false;
    const blk = w.child(b);
    // A pixel of slack: where the shell holds the text itself (no scroll anchoring), whole-pixel scroll offsets can
    // leave a heading a jump brought to the line a pixel below it once the page above has come in.
    // A parse-only element stands for the ids inside it: asking for those would lay it out.
    if (blk.hasAttribute("data-vf") || w.cut.has(b)) return blk.getBoundingClientRect().top <= line + 1;
    const el = blk.id === id ? blk : blk.querySelector(`#${CSS.escape(id)}`);
    return !!el && el.getBoundingClientRect().top <= line + 1;
  };

  // ---- the place of the reader, kept in the history entry so that back, forward and reload return to it ----
  // It is written down a moment after the reader scrolls, when the page is hidden or left, and before a switch. Each
  // entry has an id, by which the places are also kept here: an entry left by back or forward can no longer be
  // written to.
  const position = () => {
    if (!cur) return null;
    const w = cur.win, j = w.anchorIndex();
    if (j < 0 || scrollY === 0) return { y: 0, b: 0, off: 0 };
    return { y: scrollY, b: w.k0 + j, off: w.el.children[j].getBoundingClientRect().top };
  };
  const places = new Map();
  const newId = () => Math.random().toString(36).slice(2);
  let entry = (history.state && history.state.id) || newId(), shownEntry = null, saving = 0;
  // The place on the page of the current entry, with the time it was taken; none while back or forward waits for its
  // page's data, the entry being the new page's already and the view shown still the old one.
  const placeNow = () => {
    if (!cur || shownEntry !== entry) return null;
    const pos = position();
    if (pos) pos.t = Date.now();
    return pos;
  };
  const save = () => {
    clearTimeout(saving);
    const pos = placeNow();
    if (!pos) return null;
    places.set(entry, pos);
    try { history.replaceState({ id: entry, pos }, ""); } catch {}
    return pos;
  };
  const saveSoon = () => { clearTimeout(saving); saving = setTimeout(save, 200); };
  doc.addEventListener("visibilitychange", () => { if (doc.visibilityState === "hidden") save(); });
  // What is written into the entry while the page is being left does not reach the document a reload or a return
  // starts, so that place is also left in sessionStorage under the entry's id, to be read once.
  const leftKey = "srd-left:" + root.pathname;
  addEventListener("pagehide", () => {
    const pos = save();
    if (pos) try { sessionStorage.setItem(leftKey, JSON.stringify({ id: entry, pos })); } catch {}
  });
  // A new entry for the view shown.
  const enter = (hash) => {
    entry = shownEntry = newId();
    history.pushState({ id: entry, pos: null }, "", hash);
  };
  const hashOf = (r) => "#" + r.key + ".html" + (r.frag ? "#" + r.frag : "");

  // A switch: "push" for a link followed (a new history entry, unless the link leads to the address shown), "pop" for
  // back and forward (pos the place kept), "boot" for the first view.
  let wanted = null, lastSwitch = 0, framed = true;
  const go = (r, how, pos) => {
    wanted = r;
    lastSwitch = now();   // background work holds off from the moment the reader asks, not only once the page shows
    reading = false;
    if (!SRD.pages[r.key]) {
      // A page whose data cannot be read is opened as its own file, which ?static keeps from sending the reader back.
      const fallback = () => { if (wanted === r) location.href = new URL(`${r.key}.html?static${r.frag ? "#" + r.frag : ""}`, root).href; };
      load(r.key).then(() => { if (wanted === r) go(r, how, pos); }, fallback);
      return;
    }
    const t0 = now();
    lastSwitch = t0;
    framed = false;
    requestAnimationFrame(() => { framed = true; });
    const addressed = SRD.route(location.hash), again = addressed.key === r.key && addressed.frag === r.frag;
    if (how === "push") save();
    let v = views.get(r.key);
    if (v && v === cur) {
      if (v.browse) { v.browse.restore(r.frag); if (pos) place(v, r.frag, pos); }
      else if (pos) place(v, "", pos);
      else jump(v, r.frag);
    } else show(v || make(r.key), r.frag, pos);
    if (how === "push") {
      if (again) history.replaceState({ id: entry, pos: null }, "", hashOf(r));
      else enter(hashOf(r));
    }
    shownEntry = entry;
    html.classList.remove("routing");
    if (how !== "boot") land(r, pos);
    if (warmed) requestAnimationFrame(() => setTimeout(startFill, 0));
  };
  // Without scroll anchoring, a parse-only element the browser lays out as it nears the viewport would move the text
  // read; before a jump, those within a screen above the target are laid out, so that none is left to change there.
  const settleAbove = (v, b) => {
    if (anchored) return;
    const w = v.win;
    for (let i = b - 1, px = 0; i >= w.k0 && px < innerHeight; i--) {
      px += w.hgt(i);
      settle(w.child(i));
    }
  };
  const jump = (v, frag) => {
    if (!frag) { scrollTo(0, 0); return mark(); }
    const b = v.d.ids[frag];
    if (b === undefined) return;
    const w = v.win;
    if (b < w.k0 || b >= w.k1) windowAt(v, b);
    settle(w.child(b));
    settleAbove(v, b);
    const el = find(v, frag);
    scrollTo(0, scrollY + el.getBoundingClientRect().top - (line - 1));
    w.cover(0);
    w.measure(w.k0, w.k1);
    w.spacers();
    mark();
    v.frag = frag;
    spy();
  };
  // A new document used to bring the focus to its start; here, one frame after the switch, the focus moves to the
  // heading the link led to (or the page's title; for a place returned to, the main region, so that nothing scrolls)
  // and the live region names the page, so that a screen reader follows. A name the same as the last one gets a
  // trailing no-break space, so that it is read again.
  const land = (r, pos) => requestAnimationFrame(() => setTimeout(() => {
    if (wanted !== r || !cur) return;
    const el = pos && pos.y !== 0 ? main : (r.frag && find(cur, r.frag)) || cur.article.querySelector("h1");
    if (el && !el.closest("details:not([open])")) {
      if (!el.hasAttribute("tabindex")) el.tabIndex = -1;
      el.focus({ preventScroll: true });
    }
    const text = SRD.ui.opened.replace("{title}", cur.d.t);
    announce.textContent = announce.textContent === text ? text + "\u00a0" : text;
  }, 0));
  doc.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
    const raw = a.getAttribute("href");
    if (raw.startsWith("#")) {
      // A link to a part of the shell itself (the skip link): no history entry, the focus moves there.
      const el = doc.getElementById(raw.slice(1));
      if (el) { e.preventDefault(); el.focus(); }
      return;
    }
    const r = routeOf(a.href);
    if (!r) return;
    e.preventDefault();
    go(r, "push");
  });
  // Back and forward: the place on the page left is kept by its entry's id, the one returned to comes from its entry.
  addEventListener("popstate", (e) => {
    clearTimeout(saving);
    const left = placeNow();
    if (left) places.set(entry, left);
    const state = e.state || {};
    entry = state.id || newId();
    const pos = places.get(entry) || state.pos || null;
    if (!state.id) try { history.replaceState({ id: entry, pos }, ""); } catch {}
    go(SRD.route(location.hash), "pop", pos);
  });

  // ---- a link is prepared when it is pressed, hovered or focused: its page's view is made and its first screen laid out ----
  let hover = 0;
  const intend = (r) => {
    if (!r || (cur && r.key === cur.key) || intent === r.key) return;
    intent = r.key;
    load(r.key).then(() => {
      if (intent !== r.key) return;
      let v = views.get(r.key);
      if (!v) { v = make(r.key); trim(); }
      if (v.win && !v.win.k1) {
        const b = r.frag && v.d.ids[r.frag] !== undefined ? v.d.ids[r.frag] : 0;
        windowAt(v, b);
        v.win.measure(v.win.k0, v.win.k1);
      }
    }, () => {});
  };
  const linkRoute = (t) => {
    const a = t && t.closest && t.closest("a[href]");
    return a ? routeOf(a.href) : null;
  };
  doc.addEventListener("pointerdown", (e) => intend(linkRoute(e.target)), { passive: true });
  doc.addEventListener("focusin", (e) => intend(linkRoute(e.target)));
  doc.addEventListener("pointerover", (e) => {
    clearTimeout(hover);
    const r = linkRoute(e.target);
    if (r) hover = setTimeout(() => intend(r), 50);
  }, { passive: true });

  // ---- scrolling: the window follows, the page contents and navigation follow ----
  // Within a switch's first frames nothing below the viewport is made real: it comes with the fill, in slices, instead
  // of making the frame that shows the page a long one; once the reader scrolls, the margin below comes back and the
  // fill starts, so that a quick flick finds the page ahead put in. Above the viewport, the text the browser's scroll
  // anchoring holds on to must be real from the start.
  const onFrame = () => {
    frame = 0;
    if (!cur) return;
    const y0 = scrollY;
    if (cur.win) cur.win.cover(fresh() ? 0 : innerHeight * 0.75, innerHeight * 0.75);
    shellY += scrollY - y0;   // what scroll anchoring moved for the elements put in above
    spy();
  };
  addEventListener("scroll", () => {
    if (!reading && Math.abs(scrollY - shellY) > 2) {
      reading = true;
      if (warmed) resume(0);
    }
    frame ||= requestAnimationFrame(onFrame);
    saveSoon();
  }, { passive: true });
  nav.addEventListener("toggle", () => { frame ||= requestAnimationFrame(onFrame); }, true);

  // ---- filling in the rest of a view, in slices that yield to the reader ----
  let fillBytes = 3000, parseBytes = 16000, warmed = false, dataDone = false, retry = 0;
  // Background work waits while a switch is fresh, so that none of it lands between a switch and its first frame.
  const calm = () => now() - lastSwitch >= 400;
  const fresh = () => !calm() && !reading;
  const quiet = async () => { while (!calm()) await pause(400 - (now() - lastSwitch)); };
  // The fill yields through a message channel: a timer would add its own delay between slices.
  const channel = new MessageChannel();
  let fillNext = null;
  channel.port1.onmessage = () => { const f = fillNext; fillNext = null; if (f) f(); };
  const soon = (f) => { fillNext = f; channel.port2.postMessage(0); };
  // The fill waits for a later slice in this one place, which drops the wait before: two would run two fills.
  const resume = (ms) => { clearTimeout(retry); retry = setTimeout(() => soon(fillSlice), ms); };
  const BUDGET = 8;
  // Lays out a parse-only element; one above the reader keeps the reader's text still.
  function settle(el) {
    if (!el || !el.hasAttribute("data-vf")) return;
    const v = cur && cur.article.contains(el) ? cur : null;
    const w = v ? v.win : null;
    const above = v && el.getBoundingClientRect().bottom <= 0;
    const keep = above ? w.anchor() : null, y = keep ? keep.getBoundingClientRect().top : 0, y0 = scrollY;
    el.removeAttribute("data-vf");
    el.style.removeProperty("contain-intrinsic-size");
    if (!el.getAttribute("style")) el.removeAttribute("style");
    tables(el);
    if (keep) w.hold(keep, y, y0);
  }
  main.addEventListener("contentvisibilityautostatechange", (e) => {
    if (!e.skipped && e.target.hasAttribute("data-vf")) {
      if (e.target.parentElement && e.target.parentElement.classList.contains("results")) settleCard(e.target);
      else settle(e.target);
    }
  }, true);
  const stopFill = () => { fillNext = null; clearTimeout(retry); };
  // A batch aims at about 8 ms: its size follows what the last one cost (text whose glyphs are not cached yet costs
  // ten times what cached text does). Each view starts from at most 3 KB.
  const startFill = () => { fillBytes = Math.min(fillBytes, 3000); if (cur) soon(fillSlice); };
  const bytesDown = (w, i) => { let s = 0; while (i > 0 && s < fillBytes) s += w.source(--i).length; return i; };
  const fillSlice = () => {
    if (!cur || !framed) return;
    // The fill too waits until a switch is no longer fresh: what it puts in near the viewport is laid out in the next
    // frame (a long table is tens of ms on a slow phone), which would hold up a reader who clicks on at once.
    if (fresh()) return resume(400 - (now() - lastSwitch));
    const v = cur, t0 = now();
    let more = true;
    while (more && now() - t0 < BUDGET) {
      const t1 = now();
      more = step(v, t0, t1);
    }
    if (more === "later") resume(200);
    else if (more) soon(fillSlice);
    else {
      v.filled = true;
      if (calm() && reap(now())) soon(fillSlice);
      else if (calm()) prepareNext();
      else resume(400);
    }
  };
  // One step of the fill of the shown view; true while there is more, "later" for what waits for a calm moment.
  const step = (v, t0, t1) => {
    if (v.d.cards) return cardStep(v, t0);
    const w = v.win;
    if (w.k1 < w.n) {
      // Below the reader, parse only, in batches of about 4 ms with their layout (done here, so that it does not land
      // in one long frame): the page is whole in the document within a few frames.
      let b = w.k1, got = 0;
      while (b < w.n && got < parseBytes) got += w.source(b++).length;
      w.lazy = true;
      w.append(b);
      w.lazy = false;
      w.el.lastElementChild.getBoundingClientRect();
      parseBytes = Math.max(4000, Math.min(60000, (parseBytes * 4) / Math.max(now() - t1, 0.5)));
      return true;
    }
    if (w.cut.size) {
      // An element shown in part: below the reader it grows by a batch; anywhere else it is completed at once.
      const i = w.cut.keys().next().value;
      if (w.child(i).getBoundingClientRect().top > 0) w.grow(i, fillBytes);
      else w.complete(i);
      if (!w.cut.has(i)) w.measure(i, i + 1);
      return true;
    }
    if (w.k0 > 0) {
      // Above the reader, laid out for real (a parse-only element changing size there would move the text).
      const b = w.k0;
      w.prepend(bytesDown(w, b));
      w.measure(w.k0, b);
      w.spacers();
      const took = now() - t1;
      fillBytes = Math.max(800, Math.min(60000, fillBytes * 2, (fillBytes * 8) / Math.max(took, 0.5)));
      return true;
    }
    if (!calm()) return "later";
    if (firstScreens()) return true;   // a planned page's first screen as soon as its data is in
    if (!dataDone) return "later";
    const lazy = v.article.querySelector(":scope > [data-vf]");
    if (!lazy) return false;
    // Settling, top down: each parse-only element laid out, a few per slice.
    for (let el = lazy; el && now() - t0 < BUDGET; el = el.nextElementSibling) {
      if (!el.hasAttribute("data-vf")) continue;
      settle(el);
      el.getBoundingClientRect();
    }
    w.measure(w.k0, w.k1);
    w.spacers();
    return true;
  };
  addEventListener("beforeprint", () => { if (cur) complete(cur); });
  // Everything of a view in and laid out, at once (for print).
  const complete = (v) => {
    if (v.d.cards) {
      v.win.append(v.win.n);
      v.win.prepend(0);
      v.ul.querySelectorAll(":scope > [data-vf]").forEach(settleCard);
      v.ul.querySelectorAll(":scope > li").forEach((li) => putText(v, li.firstElementChild));
      return;
    }
    const w = v.win;
    w.completeAll();
    w.append(w.n);
    w.prepend(0);
    v.article.querySelectorAll(":scope > [data-vf]").forEach(settle);
  };

  // ---- collection views: the cards as data, windowed; a card's text put in when it opens ----
  // The cards of a collection page's data as the filters read them (made while the reader reads, or when first shown).
  function prepare(d) {
    if (d.prepared) return;
    d.prepared = d.cards.map(([, , , tags, sorts, names, name], i) => ({
      i, tags: new Set(tags.split(" ")), data: sorts, name: name.replace(/[\u00b0\u02c9]/g, ""), names: names.map(fold),
    }));
    d.open = new Set();
  }
  function cards(v) {
    const d = v.d;
    prepare(d);
    const list = d.prepared, ul = v.ul;
    let order = list.map((c) => c.i), cardH = 0;
    v.texts = false;
    v.cursor = 0;
    // The card as its page's file has it; data-i finds its data; its text comes when it is opened or with the fill.
    const cardHtml = (i, lazy) => {
      const [pre, text, post] = d.cards[i];
      const open = d.open.has(i);
      const head = pre.replace("<li ", `<li data-i="${i}"${lazy ? ' data-vf=""' : ""} `);
      return `${open ? head.replace('<details class="result">', '<details class="result" open>') : head}\n${open || v.texts ? text : ""}\n${post}`;
    };
    v.win = new Win(v, ul, 0, (j, lazy) => cardHtml(order[j], lazy), () => cardH || 64, null);
    v.win.added = function (a, b) {
      if (!this.lazy) for (let i = a; i < b; i++) tables(this.child(i));
    };
    ul.addEventListener("click", (e) => {
      const s = e.target.closest("summary");
      if (s && s.parentElement.classList.contains("result")) putText(v, s.parentElement);
    });
    ul.addEventListener("toggle", (e) => {
      const det = e.target;
      if (!det.classList || !det.classList.contains("result")) return;
      const i = +det.parentElement.dataset.i;
      if (det.open) { d.open.add(i); putText(v, det); } else d.open.delete(i);
    }, true);
    const showOrder = (wanted) => {
      order = wanted;
      const w = v.win;
      w.n = order.length;
      w.h = new Float32Array(w.n);
      v.cursor = 0;
      if (v.el.classList.contains("parked")) { w.reset(0, Math.min(w.n, 20)); return; }
      const room = Math.max(120, innerHeight - Math.max(0, ul.getBoundingClientRect().top));
      w.reset(0, w.upto(0, room));
      w.cover(0);
      if (!cardH && w.k1 > w.k0) {
        w.measure(w.k0, w.k1);
        let closed = 0, n = 0;
        for (let j = w.k0; j < w.k1; j++) if (!d.open.has(order[j])) { closed += w.h[j]; n++; }
        if (n) { cardH = closed / n; ul.style.setProperty("--ch", cardH + "px"); }
      }
      w.spacers();
      if (v === cur) startFill();
    };
    const commit = (hash, push) => {
      if (v !== cur || hash === v.frag) return;
      v.frag = hash;
      const url = "#" + v.key + ".html" + (hash ? "#" + hash : "");
      if (push) { save(); enter(url); } else history.replaceState(history.state, "", url);
    };
    v.browse = browser(v.article, v.aside, list, showOrder, commit);
    const restore = v.browse.restore;
    v.browse.restore = (hash) => { v.frag = hash; restore(hash); };
  }
  wide.addEventListener("change", () => { for (const v of views.values()) if (v.browse) v.browse.place(); });
  function putText(v, det) {
    const box = det.lastElementChild;
    if (!box.firstElementChild) box.innerHTML = "\n" + v.d.cards[+det.parentElement.dataset.i][1] + "\n";
  }
  function settleCard(li) {
    li.removeAttribute("data-vf");
  }
  const placeCards = (v, frag, pos) => {
    if (!v.restored || v.frag !== frag) { v.restored = true; v.browse.restore(frag); }
    v.win.cover(0);
    if (pos && pos.y !== 0 && v.win.n) {
      const b = Math.min(pos.b, v.win.n - 1);
      if (b < v.win.k0 || b >= v.win.k1) v.win.reset(Math.max(0, b - 1), Math.max(b + 1, v.win.upto(b, innerHeight)));
      scrollTo(0, scrollY + v.win.child(b).getBoundingClientRect().top - pos.off);
      v.win.cover(0);
    } else scrollTo(0, 0);
    v.win.spacers();
    mark();
  };
  const cardStep = (v, t0) => {
    const w = v.win;
    if (!w.done()) {
      // The cards are put in skipping layout, so they go in by the hundred.
      w.lazy = true;
      if (w.k1 < w.n) w.append(w.k1 + 120);
      if (w.k0 > 0) w.prepend(w.k0 - 120);
      w.lazy = false;
      return true;
    }
    if (!calm()) return "later";
    if (firstScreens()) return true;   // a planned page's first screen as soon as its data is in
    if (!dataDone) return "later";
    // Then the cards' texts, so that find-in-page and print reach them, and then each card laid out.
    const kids = w.el.children;
    v.texts = true;
    while (v.cursor < kids.length && now() - t0 < BUDGET) {
      const li = kids[v.cursor++];
      putText(v, li.firstElementChild);
      if (li.hasAttribute("data-vf")) { settleCard(li); li.getBoundingClientRect(); }
    }
    return v.cursor < kids.length;
  };

  // ---- the pages most likely next are prepared while the reader reads: made, filled and laid out while parked ----
  let plan = null;
  // The pages planned: the collection pages (they cost the most to make), the pager's neighbours, the chapters.
  const planned = () => {
    if (!plan) {
      const keys = [];
      const add = (href) => { const r = routeOf(new URL(href, root).href); if (r && !keys.includes(r.key)) keys.push(r.key); };
      SRD.collections.forEach((k) => add(`${k}.html`));
      cur.el.querySelectorAll(".pager a").forEach((a) => add(a.getAttribute("href")));
      navChapters.forEach((li) => add(li.firstElementChild.getAttribute("href")));
      plan = keys.slice(0, Math.max(0, LIMIT - 2));
    }
    return plan.filter((k) => k !== cur.key && SRD.pages[k]);
  };
  // The first screen of one page planned that lacks it, made and laid out while parked; false when none lacks it.
  // These come before the rest of the page shown is laid out (one page per step), so that a reader who keeps
  // switching still finds the pages planned ready.
  const firstScreens = () => {
    const key = planned().find((k) => !(views.get(k) && views.get(k).first));
    if (!key) return false;
    const v = views.get(key) || make(key);
    v.first = true;
    if (v.d.cards) {
      if (!v.restored) { v.restored = true; v.browse.restore(""); }
    } else if (!v.win.k1) windowAt(v, 0);
    if (v.win.el.lastElementChild) v.win.el.lastElementChild.getBoundingClientRect();
    return true;
  };
  // Then, the page shown laid out, the rest of each page planned.
  const prepareNext = () => {
    if (!calm() || !cur) return;
    if (firstScreens()) return soon(fillSlice);
    if (!dataDone) return;
    const key = planned().find((k) => !(views.get(k) && views.get(k).ready));
    if (!key) return;
    prepSlice(views.get(key) || make(key));
  };
  const prepSlice = (v) => {
    if (!calm() || cur === v || !views.has(v.key)) return resume(400);
    const t0 = now();
    while (now() - t0 < BUDGET) {
      if (v.d.cards) {
        const w = v.win;
        if (!v.restored) { v.restored = true; v.browse.restore(""); continue; }
        if (!w.done()) {
          // As many cards as about 8 ms lays out, by what the last batch took.
          const t1 = now();
          v.batch = v.batch || 8;
          w.append(w.k1 + v.batch);
          w.el.lastElementChild.getBoundingClientRect();
          v.batch = Math.max(2, Math.min(200, Math.round((v.batch * 8) / Math.max(now() - t1, 0.5))));
          continue;
        }
        v.ready = true;
        break;
      }
      const w = v.win;
      if (!w.k1) { w.reset(0, 1); continue; }
      w.completeAll();
      if (w.k1 < w.n) {
        let b = w.k1, got = 0;
        while (b < w.n && got < fillBytes) got += w.source(b++).length;
        const t1 = now();
        w.append(b);
        w.el.lastElementChild.getBoundingClientRect();
        const took = now() - t1;
        fillBytes = Math.max(800, Math.min(60000, fillBytes * 2, (fillBytes * 8) / Math.max(took, 0.5)));
        continue;
      }
      if (w.k0 > 0) { w.prepend(w.k0 - 20); continue; }
      v.ready = true;
      break;
    }
    soon(fillSlice);
  };

  // ---- width changes: heights are measured again ----
  let width = innerWidth;
  addEventListener("resize", () => {
    if (innerWidth === width) return;
    width = innerWidth;
    for (const v of views.values()) if (v.win) { v.win.h.fill(0); v.win.spacers(); }
  });

  // ---- first view; then, while the reader reads: every font, every page's data, the search index, the navigation ----
  measureLine();
  calibrate(main.clientWidth);
  main.querySelectorAll(":scope > article, :scope > .pager").forEach((el) => el.remove());
  doc.querySelectorAll(".layout > aside").forEach((el) => el.remove());
  if (!SRD.pages[SRD.first.key]) return SRD.fallback();
  // The place to return to: the entry's, or the one left at pagehide if that is newer (a crash or a dropped tab leaves
  // none, and an older one must not win).
  let kept = (history.state && history.state.pos) || null;
  try {
    const left = JSON.parse(sessionStorage.getItem(leftKey));
    sessionStorage.removeItem(leftKey);
    if (left && left.id === entry && left.pos && (!kept || (left.pos.t || 0) > (kept.t || 0))) kept = left.pos;
  } catch {}
  try { history.replaceState({ id: entry, pos: kept }, ""); } catch {}
  go(SRD.first, "boot", kept);
  // Every font starts to load right after the first frame: a font not loaded yet is loaded inside the layout that first
  // needs it, so a switch soon after the first view would take tens of ms longer.
  const fontsIn = new Promise((resolve) => requestAnimationFrame(() => setTimeout(() => {
    Promise.all([...doc.fonts].filter((f) => f.status === "unloaded").map((f) => f.load().catch(() => {}))).then(resolve);
  }, 0)));
  // The place returned to is set before every font is in, and text whose font comes later changes height; once they
  // are in, the place is set again, unless the reader has moved meanwhile: an input that scrolls, or an offset away
  // from where the shell left it by more than a quarter of the viewport (a drag of the scroll bar sends no input
  // event; the browser's scroll anchoring moves the offset by tens of px as fonts come in).
  if (kept && kept.y !== 0) {
    let moved = false;
    const move = () => { moved = true; };
    for (const type of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(type, move, { once: true, passive: true });
    fontsIn.then(() => {
      if (moved || Math.abs(scrollY - shellY) > innerHeight / 4 || !cur || cur.key !== SRD.first.key) return;
      const w = cur.win, b = Math.min(kept.b, w.n - 1);
      if (b >= w.k0 && b < w.k1) scrollTo(0, scrollY + w.child(b).getBoundingClientRect().top - kept.off);
      mark();
    });
  }
  const warm = async () => {
    await doc.fonts.ready;
    await fontsIn;
    warmed = true;
    startFill();
    // The collection pages first, then the pages in the order of the navigation.
    const keys = [...new Set([...SRD.collections, ...navLinks.map((a) => a.getAttribute("href").split("#")[0].slice(0, -5)), ...SRD.known])];
    for (const key of keys) {
      if (!SRD.known.has(key) || SRD.pages[key]) continue;
      await quiet();
      await load(key).catch(() => {});
      if (SRD.pages[key] && SRD.pages[key].cards) prepare(SRD.pages[key]);
      await pause(0);
    }
    dataDone = true;
    await quiet();
    await searchIndex().catch(() => {});
    await warmNav();
    startFill();
  };
  if (doc.readyState === "complete") warm();
  else addEventListener("load", warm, { once: true });
})();
