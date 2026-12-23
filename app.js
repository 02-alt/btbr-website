(function () {
  // ---- persistent audio: created once, survives soft navigations ----
  if (!window.__btbrAudio) {
    var a = document.createElement("audio");
    a.src = "assets/alesund.mp3";
    a.preload = "none";
    document.body.appendChild(a);
    window.__btbrAudio = a;
    a.addEventListener("play", reflect);
    a.addEventListener("pause", reflect);
    a.addEventListener("ended", reflect);
  }
  var audio = window.__btbrAudio;

  // ---- shared click-to-enlarge lightbox: created once, survives soft nav ----
  if (!window.__btbrLightbox) {
    var box = document.createElement("div");
    box.className = "lightbox";
    box.id = "lightbox";
    box.appendChild(document.createElement("img"));
    var close = document.createElement("button");
    close.className = "lightbox-close";
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    close.innerHTML = "&times;";
    box.appendChild(close);
    // Apple-style arrows to step through the other pictures of the page
    // (only shown when the picture belongs to a set)
    [["prev", "Previous", "M15 5l-7 7 7 7"], ["next", "Next", "M9 5l7 7-7 7"]].forEach(function (a) {
      var b = document.createElement("button");
      b.className = "lightbox-nav lightbox-" + a[0];
      b.type = "button";
      b.setAttribute("aria-label", a[1]);
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + a[2] + '"/></svg>';
      b.addEventListener("click", function (e) { e.stopPropagation(); stepLightbox(a[0] === "next" ? 1 : -1); });
      box.appendChild(b);
    });
    var count = document.createElement("div");
    count.className = "lightbox-count";
    box.appendChild(count);
    document.body.appendChild(box);
    // tap anywhere else (backdrop, image or the × button) closes
    box.addEventListener("click", function () {
      box.classList.remove("open");
    });
    // swipe left / right on touch screens
    var x0 = null;
    box.addEventListener("touchstart", function (e) { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    box.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) { box.__swiped = true; stepLightbox(dx < 0 ? 1 : -1); setTimeout(function () { box.__swiped = false; }, 400); }
    });
    box.addEventListener("click", function (e) { if (box.__swiped) { e.stopImmediatePropagation(); box.classList.add("open"); } }, true);
    window.__btbrLightbox = box;
  }
  var lightbox = window.__btbrLightbox;

  // set: optional list of {src, alt} the picture belongs to; i: its place in it
  function openLightbox(src, alt, set, i) {
    lightbox.__set = set && set.length > 1 ? set : null;
    lightbox.__i = lightbox.__set ? i : 0;
    showLightbox(src, alt, false);
    lightbox.classList.add("open");
  }
  function showLightbox(src, alt, fade) {
    var img = lightbox.querySelector("img");
    var set = lightbox.__set, i = lightbox.__i;
    lightbox.classList.toggle("has-set", !!set);
    if (set) {
      lightbox.querySelector(".lightbox-prev").disabled = i <= 0;
      lightbox.querySelector(".lightbox-next").disabled = i >= set.length - 1;
      lightbox.querySelector(".lightbox-count").textContent = (i + 1) + " / " + set.length;
      // warm up the neighbours so stepping feels instant
      [i - 1, i + 1].forEach(function (k) { if (set[k]) { var p = new Image(); p.src = set[k].src; } });
    }
    img.classList.add("is-swapping");
    var swap = function () {
      img.onload = function () { img.onload = null; fitLightbox(); img.classList.remove("is-swapping"); };
      img.src = src; img.alt = alt || "";
      if (img.complete && img.naturalWidth) img.onload();
    };
    if (fade) setTimeout(swap, 140); else swap();
  }
  // size the picture ourselves (fit the screen, never upscale): Safari kept a
  // swapped picture at a tiny size when left to the flex layout
  function fitLightbox() {
    var img = lightbox.querySelector("img");
    var nw = img.naturalWidth, nh = img.naturalHeight;
    if (!nw || !nh) return;
    var phone = window.innerWidth <= 760;
    var maxW = phone ? window.innerWidth - 28 : window.innerWidth * 0.94;
    var maxH = window.innerHeight * (phone ? 0.82 : 0.92);
    var k = Math.min(1, maxW / nw, maxH / nh);
    img.style.width = Math.round(nw * k) + "px";
    img.style.height = Math.round(nh * k) + "px";
  }
  window.addEventListener("resize", function () { if (lightbox.classList.contains("open")) fitLightbox(); });
  function stepLightbox(d) {
    var set = lightbox.__set;
    if (!set || !lightbox.classList.contains("open")) return;
    var k = lightbox.__i + d;
    if (k < 0 || k >= set.length) return;
    lightbox.__i = k;
    showLightbox(set[k].src, set[k].alt, true);
  }

  function reflect() {
    var p = document.getElementById("play");
    if (p) p.textContent = tr(audio.paused ? "Play song" : "Pause");
  }

  // ---- smooth open/close for <details> accordions (FAQ) ----
  // Native <details> snaps open. We wrap the answer in a grid "reveal" row and
  // ease grid-template-rows 0fr -> 1fr (with a matching opacity fade), which is
  // buttery and needs no height measuring. Degrades to an instant toggle if JS
  // is off, and collapses under prefers-reduced-motion.
  function wireDetails(details) {
    if (details.__smooth) return;
    details.__smooth = true;
    var summary = details.querySelector(":scope > summary");
    var body = details.querySelector(":scope > *:not(summary)");
    if (!summary || !body) return;

    // wrap the answer so we have a grid row to animate
    var reveal = document.createElement("div");
    reveal.className = "faq-reveal";
    details.insertBefore(reveal, body);
    reveal.appendChild(body);

    // run fn once the row transition ends (with a timeout fallback so state
    // never gets stuck if transitionend doesn't fire)
    function onRowEnd(fn, ms) {
      var called = false;
      function once() {
        if (called) return;
        called = true;
        reveal.removeEventListener("transitionend", handler);
        clearTimeout(timer);
        fn();
      }
      function handler(ev) {
        if (ev.target === reveal && ev.propertyName === "grid-template-rows") once();
      }
      reveal.addEventListener("transitionend", handler);
      var timer = setTimeout(once, ms);
    }

    summary.addEventListener("click", function (e) {
      e.preventDefault();
      if (details.__busy) return;
      details.__busy = true;

      if (details.open) {
        // closing: ease the row back to 0fr, then drop the open attribute
        details.classList.remove("is-open");
        onRowEnd(function () {
          details.open = false;
          details.__busy = false;
        }, 500);
      } else {
        // opening: show the content collapsed (0fr), then flip to 1fr
        details.open = true;
        reveal.getBoundingClientRect(); // lock in the 0fr start state
        details.classList.add("is-open");
        onRowEnd(function () {
          details.__busy = false;
        }, 650);
      }
    });
  }

  function wireFaq() {
    var list = document.querySelectorAll("details.faq, details.faq-item");
    for (var i = 0; i < list.length; i++) wireDetails(list[i]);
  }

  // ---- (re)bind page-specific controls after each navigation ----
  function bindPage() {
    // the about page's clock: day month year, hours:minutes:seconds, ticking
    var clock = document.getElementById("bareClock");
    clearInterval(window.__bareClock);
    if (clock) {
      var tick = function () {
        var d = new Date(), p2 = function (n) { return (n < 10 ? "0" : "") + n; };
        clock.textContent = d.getDate() + " " + (d.getMonth() + 1) + " " + d.getFullYear() + " " + p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds());
      };
      tick(); window.__bareClock = setInterval(tick, 1000);
    }
    var play = document.getElementById("play");
    if (play) {
      reflect();
      play.onclick = function () {
        if (audio.paused) audio.play();
        else audio.pause();
      };
    }
    wireFaq();
    wireImages();
    wireReveal();
    wireClips();
    wireZoom();
    applyLang(false);
    if (window.__btbrInitCuration) window.__btbrInitCuration();
    if (window.__btbrInitHomeSoon) window.__btbrInitHomeSoon();
    if (window.__btbrInitStudioLink) window.__btbrInitStudioLink();
  }

  // ---- Cabin's screens: the folio lab's Mac + iPhone mockup (matthieuc.com/lab).
  // The view switch is folio case.js's, line for line: a segmented control built
  // from data-views, and the devices moved to their new left/width with a FLIP
  // measured from wherever they are, so a quick second click simply turns around.
  // The chips are the lab's Curation Studio: one per screen, and each device keeps
  // two shots, the new one cross-fading in once it has loaded (never a blank frame).
  function wireClips() {
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var LABELS = { both: "Both", mac: "Mac", iphone: "iPhone", device: "MacBook", window: "Window" };
    document.querySelectorAll(".clip").forEach(function (clip) {
      var card = clip.querySelector(".clip__card[data-views]");
      if (!card || card.__seg) return;
      card.__seg = true;
      var views = card.dataset.views.split(",");
      card.dataset.view = views[0];
      var seg = document.createElement("div");
      seg.className = "seg";
      seg.setAttribute("role", "group");
      seg.setAttribute("aria-label", "Show");
      seg.innerHTML = '<span class="seg__thumb" aria-hidden="true"></span>' + views.map(function (v) {
        return '<button type="button" class="seg__btn" data-v="' + v + '">' + LABELS[v] + "</button>";
      }).join("");
      card.appendChild(seg);
      var thumb = seg.querySelector(".seg__thumb");
      var btns = [].slice.call(seg.querySelectorAll(".seg__btn"));
      function place() {
        var on = btns.filter(function (b) { return b.dataset.v === card.dataset.view; })[0];
        btns.forEach(function (b) { b.setAttribute("aria-pressed", String(b === on)); });
        thumb.style.width = on.offsetWidth + "px";
        thumb.style.transform = "translateX(" + on.offsetLeft + "px)";
      }
      var stage = card.querySelector(".clip__stage");
      var devs = stage ? [].slice.call(stage.querySelectorAll(".device")) : [];
      var EASE = "cubic-bezier(.32, .72, 0, 1)";
      function switchTo(v) {
        var before = devs.map(function (d) { return d.getBoundingClientRect(); });
        devs.forEach(function (d) { if (d._flip) { d._flip.cancel(); d._flip = null; } });
        card.dataset.view = v;
        if (reduce || !Element.prototype.animate) return;
        devs.forEach(function (d, i) {
          var a = before[i], b = d.getBoundingClientRect();
          if (!a.width || !b.width) return;
          var dx = (a.left + a.width / 2) - (b.left + b.width / 2);
          var dy = (a.top + a.height / 2) - (b.top + b.height / 2);
          var k = a.width / b.width;
          if (Math.abs(dx) < .5 && Math.abs(dy) < .5 && Math.abs(k - 1) < .001) return;
          d._flip = d.animate(
            [{ transform: "translate(" + dx + "px," + dy + "px) scale(" + k + ")" }, { transform: "none" }],
            { duration: 500, easing: EASE, composite: "add" });   /* added on top of the view's own fade/slide */
          d._flip.onfinish = function () { d._flip = null; };
        });
      }
      btns.forEach(function (b) {
        b.addEventListener("click", function () {
          if (card.dataset.view === b.dataset.v) return;
          switchTo(b.dataset.v);
          place();
          card.dispatchEvent(new CustomEvent("clip:change"));
        });
      });
      place();
      // for the enlarged view (wireZoom): it sets the view directly, its devices glide there
      card.__clip = { setView: function (v) {
        if (card.dataset.view === v) return;
        card.dataset.view = v; place(); card.dispatchEvent(new CustomEvent("clip:change"));
      } };
      // the labels change width when the page turns French: keep the thumb under its button
      if (window.ResizeObserver) new ResizeObserver(place).observe(seg);
      addEventListener("resize", place);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);

      // the screens (Cabin only: its chips tray)
      var chips = clip.querySelector(".studio-try__chips");
      if (!chips) return;
      chips.parentNode.addEventListener("click", function (e) { e.stopPropagation(); });   // trying a screen is not a click to enlarge (lab.html)
      var SCREENS = [
        ["stack", "Library", "/assets/work/cabin-mac-stack.webp", "Cabin on a MacBook: the Stack, your covers leaning one behind the other while Justice’s Grand Theft Auto VI score plays",
          "/assets/work/cabin-ios-crate.webp", "Cabin on iPhone: the Crate, your records to flip through"],
        ["album", "Album", "/assets/work/cabin-mac-album.webp", "Cabin on a MacBook: Grand Theft Auto VI, its tracks under the cover",
          "/assets/work/cabin-ios-album.webp", "Cabin on iPhone: an album page, grown out of its cover"],
        ["playing", "Now Playing", "/assets/work/cabin-mac-nowplaying.webp", "Cabin on a MacBook: Now Playing, the cover large over the window in its colour",
          "/assets/work/cabin-ios-player.webp", "Cabin on iPhone: the swipe player"],
        ["grid", "Grid", "/assets/work/cabin-mac-grid.webp", "Cabin on a MacBook: the Grid, every album laid flat with its filters",
          "/assets/work/cabin-ios-grid.webp", "Cabin on iPhone: your whole shelf as a grid"],
        ["playlists", "Playlists", "/assets/work/cabin-mac-playlists.webp", "Cabin on a MacBook: Playlists, with your best of the month and radio stations made from your collection",
          "/assets/work/cabin-ios-playlists.webp", "Cabin on iPhone: Playlists"]
      ];
      var sets = devs.map(function (d) { return { shots: [].slice.call(d.querySelectorAll(".clip__shot")), front: 0 }; });
      var cur = SCREENS[0][0], token = 0;
      // in English, with the French on top when the page is French (as applyLang leaves it)
      function setAlt(img, en) {
        var fr = en && tr(en);
        img.removeAttribute("data-en-alt");
        if (fr && fr !== en) img.setAttribute("data-en-alt", en);
        img.alt = fr || "";
      }
      function settle(set) {
        clearTimeout(set.t);
        set.shots.forEach(function (im) { im.classList.add("no-fade"); im.classList.remove("is-under"); });
        void set.shots[0].offsetWidth;
      }
      // the Studio's show(), for both devices at once: load the back shots, then swap
      function show(s) {
        var my = ++token, left = sets.length;
        var swap = function () {
          if (my !== token) return;
          sets.forEach(function (set, i) {
            var back = set.shots[1 - set.front], front = set.shots[set.front];
            settle(set);
            back.classList.remove("no-fade"); back.classList.add("is-on"); back.removeAttribute("aria-hidden"); setAlt(back, s[3 + 2 * i]);
            front.classList.add("no-fade", "is-under"); front.classList.remove("is-on"); front.setAttribute("aria-hidden", "true"); setAlt(front, ""); set.front = 1 - set.front;
            set.t = setTimeout(function () { front.classList.remove("is-under"); }, 320);
          });
        };
        sets.forEach(settle);   // a fade still running ends now, so the shot about to load is hidden
        sets.forEach(function (set, i) {
          var back = set.shots[1 - set.front], src = s[2 + 2 * i];
          var done = function () { back.onload = null; if (--left === 0) swap(); };
          if (back.getAttribute("src") === src && back.complete) { done(); return; }
          back.onload = done; back.src = src;
        });
      }
      function setKey(k) {
        cur = k;
        [].forEach.call(chips.children, function (c) { c.setAttribute("aria-pressed", String(c.dataset.k === k)); });
        show(SCREENS.filter(function (s) { return s[0] === k; })[0]);
        card.dispatchEvent(new CustomEvent("clip:change"));
      }
      card.__clip.screens = SCREENS;
      card.__clip.key = function () { return cur; };
      card.__clip.setKey = function (k) { if (k !== cur) setKey(k); };
      SCREENS.forEach(function (s) {
        var c = document.createElement("button"); c.type = "button"; c.className = "studio-chip"; c.dataset.k = s[0]; c.textContent = s[1];
        c.setAttribute("aria-pressed", String(s[0] === cur));
        c.addEventListener("click", function () { if (s[0] !== cur) setKey(s[0]); });
        chips.appendChild(c);
      });
      // the other screens load once the page has settled, so a chip answers at once
      var preload = function () { SCREENS.slice(1).forEach(function (s) { [s[2], s[4]].forEach(function (u) { var im = new Image(); im.decoding = "async"; im.src = u; }); }); };
      if (document.readyState === "complete") setTimeout(preload, 600); else addEventListener("load", function () { setTimeout(preload, 600); });
    });
  }

  // ---- Zoom: folio's click-to-enlarge (case.js "Zoom" + lab.html's Dynamic Island).
  // Click (or Enter on) the mockup and it grows out of its card to fill the screen,
  // re-laid out at full size with 2× bezels. Click anywhere, Esc or × sends it back
  // to its spot; each move starts from where the mockup is on screen. Reduced motion:
  // a short fade. Portrait phones dive into the Mac's window (or the phone fills the
  // screen). On top, the lab's island: collapsed it names what's on screen; tapped,
  // it opens the device switch and the five screens, the same state as the card's.
  // One overlay for the site, made once; cards are wired on each page (bindPage).
  var Z = null;
  function wireZoom() {
    if (!Element.prototype.animate) return;
    var cards = document.querySelectorAll(".clip__card[data-views]");
    if (!Z) { if (!cards.length) return; Z = makeZoom(); }   // made the first time a page has a mockup
    if (Z.el && !document.contains(Z.ph)) Z.reset();   // navigated away while it was open
    [].forEach.call(cards, function (c) { Z.wire(c); });
  }
  function makeZoom() {
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var EASE = "cubic-bezier(.32, .72, 0, 1)";
    var zoom = document.createElement("div");
    zoom.className = "zoom";
    zoom.setAttribute("role", "dialog");
    zoom.setAttribute("aria-modal", "true");
    zoom.innerHTML =
      '<div class="zoom__scrim"></div>' +
      '<div class="zoom__layer"></div>' +
      '<button type="button" class="zoom__close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
    document.body.appendChild(zoom);
    var layer = zoom.querySelector(".zoom__layer");
    var closeBtn = zoom.querySelector(".zoom__close");

    // 2× bezels: fetched once the page is idle, swapped in when a mockup is enlarged
    var HI = /bezel-(iphone16|mbp14)\.webp(\?.*)?$/, hiLoads = {};
    function hiSrc(src) { return HI.test(src) ? src.replace(HI, "bezel-$1@2x.webp") : null; }
    function load(hi) {
      if (!hiLoads[hi]) {
        var img = new Image();
        img.src = hi;
        hiLoads[hi] = img.decode ? img.decode() : new Promise(function (ok) { img.onload = ok; });
      }
      return hiLoads[hi];
    }
    function frames(root, fn) {
      [].forEach.call(root.querySelectorAll(".device__frame"), function (f) {
        var hi = hiSrc(f.getAttribute("src"));
        if (hi) fn(f, hi);
      });
    }
    function idleLoad() { setTimeout(function () { frames(document, function (f, hi) { load(hi); }); }, 1500); }
    if (document.readyState === "complete") idleLoad(); else addEventListener("load", idleLoad);
    function sharpen(el) {
      frames(el, function (f, hi) { load(hi).then(function () { f.src = hi; }, function () {}); });
    }

    var el = null, card = null, ph = null, anim = null, fit = null, focus = null, mode = null, maxW = 0,
        saved = "", lastFocus = null, isOpen = false;

    function target(c) { return c.querySelector(".clip__stage") || c.querySelector(".device"); }

    // Where folio's stage (1 : .5525, the devices at its percentages) sits inside a stage
    // rect on the page. On a full-screen spread the card's stage is taller than folio's
    // (styles.css): Both / Mac are folio's box fitted and centred, and in the iPhone view
    // the phone is as tall as the stage, so the box is the one that phone belongs to.
    function boxIn(r, view) {
      if (view === "iphone") {
        var pw = Math.min(r.width, r.height * 680 / 1369), W = pw / 0.274;
        return { left: r.left + (r.width - pw) / 2 - 0.363 * W, top: r.top + r.height - 0.5525 * W, width: W, height: 0.5525 * W };
      }
      var cw = Math.min(r.width, r.height / 0.5525);
      return { left: r.left + (r.width - cw) / 2, top: r.top + (r.height - 0.5525 * cw) / 2, width: cw, height: 0.5525 * cw };
    }

    // What the zoom settles on. A landscape MacBook can't grow on a portrait phone, so
    // there it dives into the screen instead: the bezel fades and the app window fills
    // the width (or, for Mac + iPhone in iPhone view, the phone fills the screen).
    function modeFor(c) {
      var view = c.dataset.view, portrait = innerWidth < 700 && innerHeight > innerWidth;
      var root = el && card === c ? el : c;   // while enlarged, the devices are in the overlay
      if (!portrait || !root.querySelector(".device--mac")) return { view: view, dive: false, focus: null };
      if (view === "iphone") return { view: view, dive: false, focus: ".device--iphone" };
      return { view: view === "both" ? "mac" : view, dive: true, focus: root.querySelector(".device__win") ? ".device__win" : ".device__screen" };
    }
    function setState(m) {
      if (m.view) layer.dataset.view = m.view; else delete layer.dataset.view;
      layer.classList.toggle("is-dive", m.dive);
    }
    // The rect to fit, in units of the mockup's width, measured in its zoomed state
    function measure(r) {
      if (!mode.focus) return { x: 0, y: 0, w: 1, h: r.height / r.width };
      layer.classList.add("is-measuring");     // no transitions: read the end state now
      var was = { view: layer.dataset.view, dive: layer.classList.contains("is-dive") };
      setState(mode);
      var f = el.querySelector(mode.focus).getBoundingClientRect();
      setState(was);
      void el.offsetWidth;
      layer.classList.remove("is-measuring");
      return { x: (f.left - r.left) / r.width, y: (f.top - r.top) / r.width, w: f.width / r.width, h: f.height / r.width };
    }
    // Size the mockup so its focus rect is as large as the viewport allows, centred
    function fitTo(f) {
      var narrow = innerWidth < 600, mx = narrow ? 20 : 56, my = narrow ? 24 : 56;
      var w = Math.min((innerWidth - mx * 2) / f.w, (innerHeight - my * 2) / f.h, maxW);
      return { left: innerWidth / 2 - (f.x + f.w / 2) * w, top: innerHeight / 2 - (f.y + f.h / 2) * w, w: w };
    }
    function lay() {
      el.style.left = fit.left + "px";
      el.style.top = fit.top + "px";
      el.style.width = fit.w + "px";
    }
    // transform that makes the full-size mockup look like it sits at rect r
    function at(r) {
      return "translate(" + (r.left - fit.left) + "px," + (r.top - fit.top) + "px) scale(" + r.width / fit.w + ")";
    }
    // Start from wherever the mockup is on screen right now (mid-flight included)
    function run(to, dur) {
      var from = "none";
      if (anim) { from = getComputedStyle(el).transform; anim.cancel(); }
      anim = el.animate([{ transform: from }, { transform: to }], { duration: dur, easing: EASE, fill: "forwards" });
      return anim;
    }

    function open(c) {
      if (isOpen) return;
      if (el && card !== c) return;            // another mockup is still flying home
      isOpen = true;
      if (!el) {
        card = c; el = target(c);
        lastFocus = document.activeElement;
        var sr = el.getBoundingClientRect(), r = boxIn(sr, c.dataset.view);
        ph = document.createElement("div");
        ph.className = el.className + " zoom-ph";
        ph.style.aspectRatio = sr.width + " / " + sr.height;
        ph.setAttribute("aria-hidden", "true");
        saved = el.getAttribute("style") || "";
        mode = modeFor(c);
        setState({ view: c.dataset.view, dive: false });
        sharpen(el);
        el.parentNode.insertBefore(ph, el);
        layer.appendChild(el);
        el.style.position = "absolute";
        el.style.margin = "0";
        el.style.maxWidth = "none";
        el.style.transformOrigin = "0 0";
        zoom.classList.add("is-on");
        fit = { left: r.left, top: r.top, w: r.width };
        lay();                                 // same size as on the page, to measure
        maxW = r.width * (mode.focus ? 6 : 3);  // a focused part (window, phone) starts smaller
        focus = measure(r);
        fit = fitTo(focus);
        lay();
        document.documentElement.classList.add("zoom-lock");
        if (reduce) {
          anim = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease" });
        } else {
          anim = el.animate([{ transform: at(r) }, { transform: "none" }], { duration: 500, easing: EASE, fill: "forwards" });
        }
        island.show(c);
      } else {
        run("none", 400);                      // caught on its way back: turn around
      }
      anim.onfinish = null;
      requestAnimationFrame(function () { zoom.classList.add("is-open"); setState(mode); });
      closeBtn.focus({ preventScroll: true });
    }

    function close() {
      if (!isOpen) return;
      isOpen = false;
      zoom.classList.remove("is-open");
      island.fold();
      setState({ view: card.dataset.view, dive: false });
      var a;
      if (reduce) {
        if (anim) anim.cancel();
        a = anim = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: "ease", fill: "forwards" });
      } else {
        a = run(at(boxIn(ph.getBoundingClientRect(), card.dataset.view)), 400);
      }
      a.onfinish = function () { home(a); };
    }
    function home(a) {
      ph.parentNode.insertBefore(el, ph);
      ph.remove();
      el.setAttribute("style", saved);
      if (!saved) el.removeAttribute("style");
      if (a) a.cancel();
      zoom.classList.remove("is-on");
      document.documentElement.classList.remove("zoom-lock");
      var f = lastFocus;
      el = card = ph = anim = mode = null;
      if (f && f.focus && document.contains(f)) f.focus({ preventScroll: true });
    }
    // the card's view changed while enlarged: the devices glide (CSS), and a portrait
    // phone re-fits to what it now focuses on, from where the mockup is
    function onChange() {
      if (!isOpen || !el) return;
      var m = modeFor(card);
      if (m.focus === mode.focus && m.dive === mode.dive) { mode = m; setState(mode); return; }
      var before = el.getBoundingClientRect();
      mode = m;
      focus = measure(before);
      fit = fitTo(focus);
      setState(mode);
      lay();
      if (reduce) return;
      if (anim) anim.cancel();
      anim = el.animate([{ transform: at(before) }, { transform: "none" }], { duration: 500, easing: EASE, fill: "forwards" });
    }

    function wire(c) {
      if (c.__zoom) return;
      c.__zoom = true;
      var t = target(c);
      if (!t) return;
      t.setAttribute("role", "button");
      t.setAttribute("tabindex", "0");
      t.setAttribute("aria-label", "Enlarge");
      c.classList.add("is-zoomable");
      c.addEventListener("click", function (e) {
        if (e.target.closest(".seg, .clip__btn")) return;
        open(c);
      });
      t.addEventListener("keydown", function (e) {
        if (isOpen || (e.key !== "Enter" && e.key !== " ")) return;
        e.preventDefault();
        open(c);
      });
      c.addEventListener("clip:change", function () { if (card === c) { onChange(); island.sync(); } });
    }

    zoom.addEventListener("click", function (e) { e.stopPropagation(); if (e.target.closest(".zoom__ui")) return; close(); });
    zoom.addEventListener("touchmove", function (e) { e.preventDefault(); }, { passive: false });   // keep the page still
    document.addEventListener("keydown", function (e) {
      if (!isOpen) return;
      var inUi = document.activeElement && document.activeElement.closest && document.activeElement.closest(".zoom__ui");
      if (e.key === "Escape" || ((e.key === "Enter" || e.key === " ") && document.activeElement !== closeBtn && !inUi)) { e.preventDefault(); close(); }
      else if (e.key === "Tab") {   // focus stays in the overlay: the close button, plus the island's controls
        e.preventDefault();
        var stops = [closeBtn].concat([].filter.call(zoom.querySelectorAll(".zoom__ui button"), function (b) { return b.offsetParent && !b.closest("[inert]"); }));
        var i = stops.indexOf(document.activeElement);
        stops[(i + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
      }
    });
    addEventListener("resize", function () {
      if (!el || !isOpen) return;
      fit = fitTo(focus);
      lay();
    });

    // ---- the island (lab.html), for a card with screens: tools = the views, states = the screens
    var island = (function () {
      var DEV = { both: "Mac & iPhone", mac: "Mac", iphone: "iPhone" };
      var LBL = { both: "Both", mac: "Mac", iphone: "iPhone" };
      var ui = document.createElement("div");
      ui.className = "zoom__ui island";
      ui.innerHTML =
        '<div class="island__shape">' +
          '<button type="button" class="island__pill" aria-expanded="false" aria-controls="islandBody"><span class="island__dot"></span><span class="island__txt"></span>' +
            '<svg class="island__chev" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg></button>' +
          '<div class="island__body" id="islandBody" inert>' +
            '<div class="island__tools" role="group"></div>' +
            '<div class="island__opts" role="group"></div>' +
          '</div>' +
        '</div>';
      zoom.appendChild(ui);
      var shape = ui.querySelector(".island__shape"), pill = ui.querySelector(".island__pill"), body = ui.querySelector(".island__body");
      var dot = ui.querySelector(".island__dot"), txt = ui.querySelector(".island__txt");
      var tools = ui.querySelector(".island__tools"), opts = ui.querySelector(".island__opts");
      var c = null, api = null, isUp = false;
      // a thumbnail is the screen as the device in view shows it (cover-cropped)
      function shotOf(s) { return c.dataset.view === "iphone" ? s[4] : s[2]; }
      function paint(t, s) {
        t.style.backgroundImage = "url(" + shotOf(s) + ")";
        t.style.backgroundSize = "cover";
        t.style.backgroundPosition = c.dataset.view === "iphone" ? "50% 30%" : "50% 50%";
      }
      function cur() { var k = api.key(); return api.screens.filter(function (s) { return s[0] === k; })[0]; }
      function render() {
        tools.setAttribute("aria-label", tr("Show")); opts.setAttribute("aria-label", tr("Screens"));
        tools.innerHTML = ""; opts.innerHTML = "";
        c.dataset.views.split(",").forEach(function (v) {
          var b = document.createElement("button"); b.type = "button"; b.dataset.v = v; b.textContent = tr(LBL[v]);
          b.addEventListener("click", function () { api.setView(v); });
          tools.appendChild(b);
        });
        api.screens.forEach(function (s) {
          var b = document.createElement("button"); b.type = "button"; b.className = "island__opt"; b.dataset.k = s[0];
          b.innerHTML = '<span class="island__thumb"></span><span></span>';
          b.lastChild.textContent = tr(s[1]);
          b.addEventListener("click", function () { api.setKey(s[0]); });
          opts.appendChild(b);
        });
        sync();
      }
      function sync() {
        if (!c) return;
        var s = cur();
        txt.innerHTML = "<b></b> <span class='muted'></span>";
        txt.firstChild.textContent = tr(s[1]);
        txt.lastChild.textContent = tr(DEV[c.dataset.view]);
        paint(dot, s);
        [].forEach.call(tools.children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.v === c.dataset.view)); });
        [].forEach.call(opts.children, function (b) {
          b.setAttribute("aria-pressed", String(b.dataset.k === s[0]));
          paint(b.firstChild, api.screens.filter(function (x) { return x[0] === b.dataset.k; })[0]);
        });
        if (!isUp) size(false);
      }
      function size(up) {
        if (up) { shape.style.setProperty("--w", body.offsetWidth + "px"); shape.style.setProperty("--h", body.offsetHeight + "px"); }
        else { shape.style.setProperty("--w", Math.ceil(pill.offsetWidth) + "px"); shape.style.setProperty("--h", "44px"); }
      }
      var byKey = false;
      function setOpen(v) {
        isUp = v; ui.classList.toggle("is-open", v); pill.setAttribute("aria-expanded", String(v));
        if (v) body.removeAttribute("inert"); else body.setAttribute("inert", "");
        requestAnimationFrame(function () { size(v); if (!byKey) return; if (v) { var on = opts.querySelector('[aria-pressed="true"]') || tools.querySelector('[aria-pressed="true"]'); on && on.focus({ preventScroll: true }); } else pill.focus({ preventScroll: true }); });
      }
      pill.addEventListener("click", function (e) { byKey = e.detail === 0; setOpen(true); });   // focus moves in only when opened from the keyboard
      // a tap outside the island, or Esc, folds it before it closes the full screen
      ui.addEventListener("click", function (e) { e.stopPropagation(); });
      zoom.addEventListener("click", function (e) { if (isUp && !e.target.closest(".island")) { e.stopImmediatePropagation(); setOpen(false); } }, true);
      document.addEventListener("keydown", function (e) { if (isUp && e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); byKey = true; setOpen(false); } }, true);
      return {
        show: function (card) {
          api = card.__clip;
          if (!api || !api.screens) { c = null; ui.classList.remove("is-ready"); return; }
          c = card; render(); ui.classList.add("is-ready");
        },
        fold: function () { if (isUp) setOpen(false); ui.classList.remove("is-ready"); },
        sync: sync
      };
    })();

    function texts() {
      zoom.setAttribute("aria-label", tr("Enlarged view"));
      closeBtn.setAttribute("aria-label", tr("Close"));
    }
    texts();
    var _show = island.show;
    island.show = function (c) { texts(); _show(c); };
    return {
      wire: wire,
      get el() { return el; },
      get ph() { return ph; },
      reset: function () {
        if (!el) return;
        isOpen = false; if (anim) anim.cancel();
        zoom.classList.remove("is-open"); island.fold();
        el.removeAttribute("style"); el = card = ph = anim = mode = null;
        layer.innerHTML = "";
        zoom.classList.remove("is-on");
        document.documentElement.classList.remove("zoom-lock");
      }
    };
  }

  // ---- subtle scroll reveal: screenshots + the FAQ block fade/rise into view.
  // Progressive enhancement — if there's no IntersectionObserver or the user
  // asked for reduced motion, we never hide anything, so content stays visible.
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function wireReveal() {
    if (reduceMotion || !("IntersectionObserver" in window)) return;
    var targets = document.querySelectorAll(".shots .shot, .project-foot");
    if (!targets.length) return;
    if (!window.__btbrRevealObs) {
      window.__btbrRevealObs = new IntersectionObserver(function (entries, obs) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            entries[i].target.classList.add("reveal-in");
            obs.unobserve(entries[i].target);
          }
        }
      }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    }
    for (var j = 0; j < targets.length; j++) {
      var t = targets[j];
      if (t.__reveal) continue;
      t.__reveal = true;
      t.classList.add("reveal-init");
      window.__btbrRevealObs.observe(t);
    }
  }

  // make every screenshot (and the about photo) open in the shared lightbox
  function wireImages() {
    // the MacBooks (Reed) and the screen tiles (Cabin) on the app pages open their
    // screenshot, in the lightbox with arrows to the others of the page; the label
    // is read on click, so it is in the page's language
    var devs = document.querySelectorAll(".sp-dev[data-full], .sp-shot[data-full]");
    function devSet() {
      return Array.prototype.map.call(devs, function (el) {
        return { src: el.getAttribute("data-full"), alt: el.getAttribute("aria-label") || "" };
      });
    }
    Array.prototype.forEach.call(devs, function (el, k) {
      if (el.__zoom) return;
      el.__zoom = true;
      el.addEventListener("click", function () { var set = devSet(); openLightbox(set[k].src, set[k].alt, set, k); });
    });
    var shots = document.querySelectorAll(".shot img");
    var shotSet = Array.prototype.map.call(shots, function (el) { return { src: el.currentSrc || el.src, alt: el.alt }; });
    var imgs = document.querySelectorAll(".shot img, .about-photo");
    for (var i = 0; i < imgs.length; i++) {
      var im = imgs[i];
      if (im.__zoom) continue;
      im.__zoom = true;
      im.style.cursor = "zoom-in";
      im.addEventListener("click", function () {
        var k = Array.prototype.indexOf.call(shots, this);
        if (k >= 0) shotSet[k] = { src: this.currentSrc || this.src, alt: this.alt };
        openLightbox(this.currentSrc || this.src, this.alt, k >= 0 ? shotSet : null, k);
      });
    }
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      var lb = document.getElementById("lightbox");
      if (lb) lb.classList.remove("open");
    }
    if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && lightbox.classList.contains("open")) {
      e.preventDefault();
      stepLightbox(e.key === "ArrowRight" ? 1 : -1);
    }
  });

  // ---- soft navigation so the audio never tears down ----
  function swap(html) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    var next = doc.querySelector(".frame");
    var cur = document.querySelector(".frame");
    if (!next || !cur) return false;
    var incoming = document.importNode(next, true);
    // the about page carries its own "develop-in" entrance, as do home, apps,
    // curation and the app pages; any other page gets the quick fade+lift.
    var themed = incoming.classList.contains("about-frame") ||
                 incoming.classList.contains("home-frame") ||
                 incoming.classList.contains("curation-frame") ||
                 incoming.classList.contains("feed-home") ||
                 incoming.classList.contains("project-frame");
    var enter = !themed;
    if (enter) incoming.classList.add("frame-enter"); // start faded/lifted
    cur.replaceWith(incoming);
    songStop();
    document.title = doc.title;
    window.scrollTo(0, 0);
    bindPage();
    if (enter) {
      // next frame: drop the class so it eases into place
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          incoming.classList.remove("frame-enter");
        });
      });
    }
    return true;
  }

  function isInternal(link) {
    if (!link) return false;
    if (link.target === "_blank" || link.hasAttribute("download")) return false;
    if (link.classList.contains("cur-next-rss")) return false;          // copies its address instead (curation)
    var href = link.getAttribute("href") || "";
    if (!href || href.charAt(0) === "#") return false;
    if (href.indexOf("mailto:") === 0) return false;
    if (href.indexOf("http") === 0 || href.indexOf("//") === 0) return false;
    return true;
  }

  document.addEventListener("click", function (e) {
    var link = e.target.closest ? e.target.closest("a") : null;
    if (!isInternal(link)) return;
    var href = link.getAttribute("href");
    e.preventDefault();
    // no-cache: revalidate with the server so a fresh deploy is picked up
    // instead of a stale copy from the browser's 10-min HTML cache.
    var page = fetch(href, { cache: "no-cache" }).then(function (r) { return r.text(); });
    function go(html) {
      if (swap(html)) history.pushState(null, "", href);
      else window.location.href = href;
    }
    var toAbout = /(^|\/)about\/?$/.test(href.split("#")[0]);
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var cur = document.querySelector(".frame");
    var fromAbout = !!cur && cur.classList.contains("about-frame");
    // apps menu <-> app pages: the current page "un-develops" (its pieces blur
    // and fade away, top to bottom) before the next one develops in
    var fromApps = !!cur && (cur.classList.contains("feed-home") ||
                             cur.classList.contains("project-frame"));
    if (fromApps && !toAbout && !reduce) {
      cur.classList.add("develop-out");
      Promise.all([page, new Promise(function (res) { setTimeout(res, 460); })])
        .then(function (arr) { go(arr[0]); })
        .catch(function () { window.location.href = href; });
    } else if (toAbout && cur && !reduce) {
      // "fade to memory": desaturate + dim the current page, then let the about
      // page develop in
      cur.classList.add("to-memory");
      Promise.all([page, new Promise(function (res) { setTimeout(res, 520); })])
        .then(function (arr) { go(arr[0]); })
        .catch(function () { window.location.href = href; });
    } else if (fromAbout && !reduce) {
      // leaving the memory: the about panel desaturates and lifts away, then the
      // page returns in colour
      cur.classList.add("leaving-memory");
      Promise.all([page, new Promise(function (res) { setTimeout(res, 440); })])
        .then(function (arr) { go(arr[0]); })
        .catch(function () { window.location.href = href; });
    } else {
      page.then(go).catch(function () { window.location.href = href; });
    }
  });

  window.addEventListener("popstate", function () {
    fetch(location.href, { cache: "no-cache" })
      .then(function (r) { return r.text(); })
      .then(function (html) { if (!swap(html)) location.reload(); });
  });

  // ---- curation: data-driven feed + in-tab reading pop-up ----
  function esc(s) { return String(s == null ? "" : s); }

  // reading language: English by default, French on request (site-wide — see
  // "site language" below). A topic stores its French in `.fr` on the topic /
  // index entry / each block; anything not translated falls back to English.
  var CUR_UI = {
    en: { open: "Open", loading: "Loading…", failed: "Couldn’t load this topic.",
          emptyT: "Curation is in the making.", emptyS: "New topics are on the way — come back soon.",
          end: "You’re at the bottom of the list." },
    fr: { open: "Ouvrir", loading: "Chargement…", failed: "Impossible de charger ce sujet.",
          emptyT: "La curation est en préparation.", emptyS: "De nouveaux sujets arrivent — revenez bientôt.",
          end: "Vous êtes en bas de la liste." }
  };
  function ui(k) { return CUR_UI[siteLang()][k]; }
  function loc(o, k) { return (siteLang() === "fr" && o.fr && o.fr[k]) || o[k] || ""; }
  var curList = null, curTopic = null;

  function authorPP(name) { var m = { "Isaaaaaaaac": "/assets/pp/isaaaaaaaac.jpg" }; return m[name] || ""; }
  // catalogue number: set at publish; older topics fall back to their place
  // in the list (the oldest is No. 001)
  function curNo(t) {
    var n = t && +t.no;
    if (!n && curList) { var i = curList.map(function (x) { return x.slug; }).indexOf(t.slug); if (i >= 0) n = curList.length - i; }
    return n ? (siteLang() === "fr" ? "N°\u00a0" : "No.\u00a0") + ("00" + n).slice(-3) : "";
  }
  // each topic can tint its room (a pale paper tone); default is the table's grey
  var ROOM_GREY = "#e6e4e6";
  function roomTone(slug) {
    var t = curTopic && curTopic.slug === slug ? curTopic : (curList || []).filter(function (x) { return x.slug === slug; })[0];
    return (t && /^#[0-9a-f]{6}$/i.test(t.tone || "") && t.tone) || ROOM_GREY;
  }
  // a dark tone flips the room's text to light
  function toneIsDark(hex) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.45;
  }
  function applyTone(modal, slug) {
    var tone = roomTone(slug);
    modal.style.setProperty("--room", tone);
    modal.classList.toggle("is-dark", toneIsDark(tone));
  }
  function youtubeId(url) { var m = String(url || "").match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([A-Za-z0-9_-]{11})/); return m ? m[1] : null; }
  // ---- a topic's soundtrack: a YouTube track played by a hidden player, one at a time,
  // with a hairline progress bar fed by the player's own updates ----
  var songNow = null;
  function songBar(card) { return (card.closest(".cur-label") || card).querySelector(".cur-song-bar span"); }
  function songStop() {
    var s = songNow; if (!s) return; songNow = null;
    if (s.frame) s.frame.remove();
    s.card.classList.remove("is-playing", "is-loading");
    var bar = songBar(s.card); if (bar) bar.style.width = "0";
    var tm = s.card.querySelector(".cur-song-time"); if (tm) tm.textContent = "";
  }
  function songCmd(s, func) { try { s.frame.contentWindow.postMessage(JSON.stringify({ event: "command", func: func, args: [] }), "*"); } catch (e) {} }
  function songToggle(card) {
    if (songNow && songNow.card === card) {
      var on = !card.classList.contains("is-playing");
      songCmd(songNow, on ? "playVideo" : "pauseVideo");
      card.classList.toggle("is-playing", on);
      return;
    }
    songStop();
    radioPause();
    if (window.__btbrAudio && !window.__btbrAudio.paused) window.__btbrAudio.pause();
    var f = document.createElement("iframe");
    f.allow = "autoplay; encrypted-media";
    f.className = "cur-song-player"; f.title = "Song player"; f.setAttribute("aria-hidden", "true"); f.tabIndex = -1;
    f.src = "https://www.youtube-nocookie.com/embed/" + card.getAttribute("data-yt") + "?enablejsapi=1&autoplay=1&playsinline=1&controls=0&start=" + (+card.getAttribute("data-start") || 0) + "&origin=" + encodeURIComponent(location.origin);
    var s = songNow = { card: card, frame: f };
    f.addEventListener("load", function () { try { f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*"); } catch (e) {} });
    document.body.appendChild(f);
    card.classList.add("is-playing", "is-loading");
  }
  window.addEventListener("message", function (e) {
    var s = songNow; if (!s || e.source !== s.frame.contentWindow) return;
    var d; try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch (x) { return; }
    var info = d && d.info; if (!info) return;
    if (info.playerState === 1) s.card.classList.remove("is-loading");
    if (info.playerState === 0) { songStop(); return; } // ended
    if (info.duration) s.dur = info.duration;
    if (info.currentTime != null && s.dur) {
      var bar = songBar(s.card); if (bar) bar.style.width = Math.min(100, info.currentTime / s.dur * 100) + "%";
      var tm = s.card.querySelector(".cur-song-time"), sec = Math.floor(info.currentTime);
      if (tm) tm.textContent = Math.floor(sec / 60) + ":" + ("0" + (sec % 60)).slice(-2);
    }
  });
  // ---- share: each topic has a page of its own (/curation/<slug>/) whose
  // link preview is the topic's label + cover; the share sheet on phones,
  // a copied link elsewhere ----
  function shareTopic(btn) {
    var m = document.querySelector(".cur-modal"); var slug = m && m.dataset.slug; if (!slug) return;
    var url = location.origin + "/curation/" + encodeURIComponent(slug) + "/";
    var t = curTopic && curTopic.slug === slug ? curTopic : null;
    var tip = btn.querySelector(".cur-share-tip");
    function said(msg) { if (!tip) return; tip.textContent = msg; btn.classList.add("is-tip"); clearTimeout(btn.__tip); btn.__tip = setTimeout(function () { btn.classList.remove("is-tip"); }, 1600); }
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      navigator.share({ title: t ? loc(t, "title") : "builtoberemembered", url: url }).catch(function () {});
      return;
    }
    var fr = siteLang() === "fr";
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject())
      .then(function () { said(fr ? "Lien copié" : "Link copied"); }, function () { window.prompt(fr ? "Copier le lien" : "Copy the link", url); });
  }
  function authorAvatar(name) { var pp = authorPP(name); return pp ? '<img class="cur-avatar" src="' + pp + '" alt="" loading="lazy">' : '<span class="cur-avatar" aria-hidden="true"></span>'; }
  function curBlocksHTML(blocks) {
    var hc = 0;
    blocks = blocks || [];
    // trailing hand/sign blocks are the sign-off: centred under a hairline, the
    // note in soft ink and the name (a sign block, or else the note's last line)
    // as the signature
    var tailFrom = blocks.length;
    while (tailFrom > 0 && /^(hand|sign)$/.test(blocks[tailFrom - 1].type)) tailFrom--;
    var tailSigned = blocks.slice(tailFrom).some(function (b) { return b.type === "sign"; });
    var html = blocks.map(function (b, bi) {
      if (b.type === "text") {
        // pasted text can carry the source page's inline fonts/sizes: drop them
        var raw = String(loc(b, "html") || "").replace(/\sstyle\s*=\s*("[^"]*"|'[^']*')/gi, "").replace(/<\/?(?:font|span)\b[^>]*>/gi, "");
        // the contenteditable bakes in <div>/<br> line breaks; split into clean
        // paragraphs and drop empty lines so spacing is even
        var parts = raw.split(/<\/?div[^>]*>|<\/?p[^>]*>|<br\s*\/?>/i);
        var paras = [];
        for (var k = 0; k < parts.length; k++) { var s = parts[k].trim(); if (s && s.replace(/<[^>]+>/g, "").replace(/&nbsp;/gi, "").trim()) paras.push(s); }
        if (!paras.length) return "";
        if (b.head) { hc++; return '<h3 class="cur-h" id="sec-' + hc + '">' + paras.join(" ") + "</h3>"; }
        return paras.map(function (p) { return "<p>" + p + "</p>"; }).join("");
      }
      if (b.type === "image") {
        var capT = loc(b, "caption");
        var cap = capT ? '<figcaption class="cur-cap">' + capT + "</figcaption>" : "";
        var note = String(loc(b, "note") || "").trim(), q = function (v) { return htmlEsc(v).replace(/"/g, "&quot;"); };
        var items = b.board && b.board.items || [];
        if (items.length) {
          // a board as prints: every window on it becomes a polaroid — the photo out of its window,
          // its note written underneath in Isaac's hand, a strip of tape — hung where the window
          // hangs, in board order. A print is taller than its window (the writing strip), so the
          // board grows by as much and the prints overlap no more than the windows did.
          var spread = 1;
          items.forEach(function (it) { spread = Math.max(spread, (it.h + it.w * 0.26) / it.h); });
          var depth = 0;                                   // how far down the lowest print reaches, so the board ends there
          items.forEach(function (it) { depth = Math.max(depth, it.y * spread + it.h + it.w * 0.26 + 3); });
          var tilts = [-2.6, 2, -1.2, 2.8, -2, 1.4], tapes = ["top", "corner", "top", "both", "corner", "top"];
          var prints = items.map(function (it, i) {
            var n = String(loc(it, "note") || "").trim(), ar = it.w / Math.max(1, it.h - it.w * 0.053);
            return '<button class="cur-hot cur-print tape-' + tapes[i % 6] + '" type="button" data-src="' + q(it.src) + '"' + (n ? ' data-note="' + q(n) + '"' : "")
              + ' aria-label="' + q(n || it.name || "View picture") + '" style="left:' + it.x + "%;top:" + (it.y * spread / depth * 100).toFixed(3) + "%;width:" + it.w + "%;--tilt:" + tilts[i % 6] + 'deg">'
              + '<span class="cur-print-in"><span class="cur-print-photo" style="aspect-ratio:' + ar.toFixed(3) + '"><img src="' + esc(it.src) + '" alt="" decoding="async"></span>'
              + '<span class="cur-print-note">' + htmlEsc(n.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')) + "</span></span></button>";
          }).join("");
          return '<figure class="cur-fig2 cur-board is-prints"><div class="cur-board-art" style="aspect-ratio:100 / ' + depth.toFixed(2) + '">' + prints + "</div>" + cap + "</figure>";
        }
        return '<figure class="cur-fig2' + (b.inset ? " inset" : "") + '"><img class="cur-zoomable" src="' + esc(b.src) + '" alt="' + esc(loc(b, "alt")) + '"'
          + (note ? ' data-note="' + q(note) + '"' : "") + ' tabindex="0" loading="lazy">' + cap + "</figure>";
      }
      if (b.type === "hand" || b.type === "sign") {
        // written in Isaac's hand (the font only has plain ASCII, so curly
        // quotes go straight; anything else falls back to the serif)
        var ht = String(loc(b, "text") || "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').trim();
        if (!ht) return "";
        var lines = htmlEsc(ht).split("\n");
        if (bi >= tailFrom && b.type === "hand" && !tailSigned && bi === blocks.length - 1 && lines.length > 1)
          return '<p class="cur-hand">' + lines.slice(0, -1).join("<br>") + '</p><p class="cur-sign">' + lines[lines.length - 1] + "</p>";
        return '<p class="cur-' + b.type + '">' + lines.join("<br>") + "</p>";
      }
      if (b.type === "quote") {
        var qt = String(loc(b, "text") || "").replace(/\sstyle\s*=\s*("[^"]*"|'[^']*')/gi, "").replace(/<\/?(?:font|span|div|p)\b[^>]*>/gi, " ").trim();
        if (!qt) return "";
        var cite = String(loc(b, "cite") || "").trim();
        return '<figure class="cur-quote"><blockquote>' + qt + "</blockquote>" + (cite ? "<figcaption>" + htmlEsc(cite) + "</figcaption>" : "") + "</figure>";
      }
      if (b.type === "video") {
        // videos sit in a dark Preview window (framed by MacWin once rendered)
        // unless the author turned it off; board videos already carry theirs
        var win = b.frame !== false && !b.board;
        var wattr = win ? ' data-win="' + htmlEsc(b.wtitle || String(loc(b, "caption") || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim() || "Video").replace(/"/g, "&quot;") + '"' : "";
        var capV = loc(b, "caption");
        var cap2 = capV ? '<figcaption class="cur-cap">' + capV + "</figcaption>" : "";
        if (/youtu\.?be/.test(b.src)) {
          var m = b.src.match(/(?:youtu\.be\/|v=|embed\/)([A-Za-z0-9_-]{11})/);
          return '<figure class="cur-fig2 cur-vid"' + wattr + '><iframe src="https://www.youtube.com/embed/' + (m ? m[1] : "") + '" allowfullscreen></iframe></figure>';
        }
        var at = b.loop ? "autoplay muted loop playsinline" : "controls playsinline";
        return '<figure class="cur-fig2"' + wattr + '><video src="' + esc(b.src) + '" ' + at + "></video>" + cap2 + "</figure>";
      }
      return "";
    });
    var tail = html.splice(tailFrom).join("");
    return html.join("") + (tail ? '<div class="cur-signoff">' + tail + "</div>" : "");
  }
  // ---- the room: a topic opens out of its cover tray and closes back into it
  // (clip-path from the tray's rect to the full room, white paper turning into
  // the grey room). Each step starts from the live on-screen value, so a
  // close mid-open just reverses.
  // critically damped spring (damping 1, `response` s) as a CSS linear() curve,
  // sampled over `dur` ms; browsers without linear() get a close cubic-bezier
  var canLinear = window.CSS && CSS.supports && CSS.supports("transition-timing-function", "linear(0, 1)");
  function springEase(response, dur) {
    if (!canLinear) return "cubic-bezier(0.25, 0.8, 0.25, 1)";
    var w = 2 * Math.PI / response, pts = [];
    for (var i = 0; i <= 40; i++) {
      var t = (i / 40) * dur / 1000, x = 1 - (1 + w * t) * Math.exp(-w * t);
      pts.push(i === 40 ? 1 : +x.toFixed(4));
    }
    return "linear(" + pts.join(", ") + ")";
  }
  function trayFor(slug) {
    return slug ? document.querySelector('.cur-card[data-slug="' + slug + '"] .cur-tray') : null;
  }
  function trayClip(panel, tray) {
    var p = panel.getBoundingClientRect(), r = tray.getBoundingClientRect();
    return "inset(" + (r.top - p.top) + "px " + (p.right - r.right) + "px " + (p.bottom - r.bottom) + "px " + (r.left - p.left) + "px round 2px)";
  }
  function stopRoom(modal) {
    var live = null, panel = modal.querySelector(".cur-modal-panel");
    if (modal.__anims && modal.__anims.length) {
      var cs = getComputedStyle(panel);
      live = { clipPath: cs.clipPath, backgroundColor: cs.backgroundColor };
      modal.__anims.forEach(function (an) { an.cancel(); });
    }
    modal.__anims = [];
    return live;
  }
  function roomAnimate(modal, opening, onDone) {
    var panel = modal.querySelector(".cur-modal-panel");
    var inner = [].slice.call(modal.querySelectorAll(".cur-modal-body, .cur-room-tools"));
    var back = modal.querySelector(".cur-modal-backdrop");
    var live = stopRoom(modal);
    var tray = trayFor(modal.dataset.slug);
    if (!panel.animate || reduceMotion || !tray) {
      // no tray to grow from (or less motion asked for): a plain cross-fade
      var f = panel.animate ? panel.animate([{ opacity: opening ? 0 : 1 }, { opacity: opening ? 1 : 0 }],
        { duration: reduceMotion ? 180 : 260, easing: "ease", fill: "both" }) : null;
      if (!f) { if (onDone) onDone(); return; }
      modal.__anims = [f];
      f.onfinish = function () { if (onDone) onDone(); };
      return;
    }
    var shut = { clipPath: trayClip(panel, tray), backgroundColor: "#ffffff" };
    var open = { clipPath: "inset(0px 0px 0px 0px round 26px)", backgroundColor: roomTone(modal.dataset.slug) };
    var from = live || (opening ? shut : open), to = opening ? open : shut;
    var dur = opening ? 720 : 560;
    var anims = [panel.animate([from, to], { duration: dur, easing: springEase(opening ? 0.5 : 0.4, dur), fill: "both" })];
    // closing: the paper dissolves into the tray as it lands
    if (!opening) anims.push(panel.animate([{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { duration: dur, easing: "linear", fill: "both" }));
    inner.forEach(function (el) {
      anims.push(el.animate(opening
        ? [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }]
        : [{ opacity: 1 }, { opacity: 0 }],
        opening ? { duration: 420, delay: 220, easing: "cubic-bezier(0.22, 0.61, 0.36, 1)", fill: "both" }
                : { duration: 160, easing: "ease-out", fill: "both" }));
    });
    if (back) anims.push(back.animate([{ opacity: opening ? 0 : 1 }, { opacity: opening ? 1 : 0 }], { duration: dur, easing: "ease", fill: "both" }));
    modal.__anims = anims;
    anims[0].onfinish = function () {
      if (opening) stopRoom(modal);  // settle: drop the fills, the CSS state takes over
      if (onDone) onDone();
    };
  }
  // ---- focus mode: an image in a topic lifts off the page and grows to fill
  // the window (a shared-element zoom on a critically damped spring) over the
  // dimmed, blurred room, with its focus note underneath. Click, Esc or ✕
  // closes it back into place; drag it (1:1) and let go — a throw or a long
  // pull dismisses (momentum projected like a scroll), anything else springs
  // back. Every step starts from the image's live position.
  var focusState = null;
  // `from` set (a picture on a board): grow it to ~1.7× its size on the board (580–860px),
  // centred, rather than filling the window — enough to read the detail
  function focusTarget(img, noteEl, from) {
    var vw = window.innerWidth, vh = window.innerHeight, m = vw < 600 ? 16 : 48;
    var nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
    var noteW = Math.min(560, vw - 2 * m);
    if (noteEl) noteEl.style.width = noteW + "px";
    var capH = noteEl ? noteEl.offsetHeight + 20 : 0;
    var maxW = vw - 2 * m;
    if (from) maxW = Math.min(maxW, Math.max(from.width * 1.7, Math.min(580, maxW)), 860);
    var tw = Math.min(maxW, (vh - 2 * m - capH) * nw / nh), th = tw * nh / nw;
    return { l: (vw - tw) / 2, t: (vh - capH - th) / 2, w: tw, h: th, noteW: noteW, vw: vw };
  }
  function focusRect(el) {
    var card = el.querySelector && el.querySelector(".cur-print-in");
    if (!card || !el.hasAttribute("data-on-print")) { var ph = el.querySelector && el.querySelector(".cur-print-photo"); return (ph || el).getBoundingClientRect(); }
    // a print hangs turned: its own (unturned) size, centred where it is on screen
    var b = card.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight, cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    return { left: cx - w / 2, top: cy - h / 2, width: w, height: h, right: cx + w / 2, bottom: cy + h / 2 };
  }
  function tiltOf(el) { return el.hasAttribute && el.hasAttribute("data-on-print") ? parseFloat(getComputedStyle(el).getPropertyValue("--tilt")) || 0 : 0; }
  function lift(f, r) { return "translate(" + (r.left - f.t.l) + "px, " + (r.top - f.t.t) + "px) scale(" + (r.width / f.t.w) + ")" + (f.rot ? " rotate(" + f.rot + "deg)" : ""); }
  function openFocus(el) {
    if (focusState) return;
    var hot = el.classList.contains("cur-hot");
    var img = hot ? new Image() : el;
    if (hot) {
      if (el.__loading) return;
      img.src = el.getAttribute("data-src");
      if (!img.complete || !img.naturalWidth) {
        el.__loading = true;
        img.onload = function () { el.__loading = false; openFocus(el); };
        img.onerror = function () { el.__loading = false; };
        return;
      }
    }
    if (!img.complete || !img.naturalWidth) return;
    var room = el.closest(".cur-modal"); if (!room) return;
    var r = focusRect(el);
    var note = el.hasAttribute("data-on-print") ? "" : el.getAttribute("data-note") || "";
    var ov = document.createElement("div");
    ov.className = "cur-focus"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", img.alt || "Image");
    ov.innerHTML = '<div class="cur-focus-back"></div><img class="cur-focus-img" alt="" draggable="false">'
      + '<p class="cur-focus-note"' + (note ? "" : " hidden") + '></p><div class="cur-focus-count" aria-hidden="true"></div>'
      + '<button class="cur-focus-close" type="button" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button>';
    var big = ov.querySelector(".cur-focus-img"), noteBox = ov.querySelector(".cur-focus-note"), noteEl = note ? noteBox : null;
    big.src = img.currentSrc || img.src; big.alt = hot ? el.getAttribute("aria-label") || "" : img.alt || "";
    if (noteEl) noteEl.textContent = note;
    room.appendChild(ov);
    var t = focusTarget(img, noteEl, hot ? r : null);
    if (hot) big.classList.add(el.classList.contains("cur-print") ? "is-print" : "is-window");
    ov.setAttribute("aria-label", big.alt || "Image");
    big.style.cssText = "left:" + t.l + "px;top:" + t.t + "px;width:" + t.w + "px;height:" + t.h + "px";
    if (noteEl) { noteEl.style.left = (t.vw - t.noteW) / 2 + "px"; noteEl.style.top = (t.t + t.h + 18) + "px"; }
    // `img` = the picture to show, `src` = what it grows out of (and returns to)
    var f = focusState = { rot: tiltOf(el), ov: ov, big: big, img: el, note: noteEl, noteBox: noteBox, count: ov.querySelector(".cur-focus-count"), back: ov.querySelector(".cur-focus-back"), close: ov.querySelector(".cur-focus-close"), t: t, anims: [] };
    focusCount(f);
    // a window on a board keeps its Preview-window corner (16pt at 726pt wide)
    f.srcR = hot ? 0 : parseFloat(getComputedStyle(img).borderTopLeftRadius) || 0;
    f.toR = hot ? 0 : 14;
    if (!hot || el.hasAttribute("data-on-print")) el.style.visibility = "hidden";   // the print itself lifts off the board
    var k = r.width / t.w, chrome = [f.close, f.count].concat(noteEl ? [noteEl] : []);
    if (reduceMotion || !big.animate) {
      f.anims = [ov.animate ? ov.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, fill: "both" }) : null].filter(Boolean);
    } else {
      f.anims.push(big.animate([{ transform: lift(f, r), borderRadius: f.srcR / k + "px" }, { transform: "none", borderRadius: f.toR + "px" }],
        { duration: 620, easing: springEase(0.42, 620), fill: "both" }));
      f.anims.push(f.back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: "ease", fill: "both" }));
      chrome.forEach(function (el) { f.anims.push(el.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 360, delay: 220, easing: "cubic-bezier(0.22, 0.61, 0.36, 1)", fill: "both" })); });
    }
    f.close.focus({ preventScroll: true });
    wireFocusDrag(f);
  }
  // ← / → (or a sideways swipe) step through every picture in the topic, in
  // page order: the picture slides out, the next one fades in at its own size
  function focusList(f) {
    var room = f.ov.closest(".cur-modal");
    if (!room) return [];
    // reading order: top to bottom, then left to right (a board's pictures
    // are stacked in z-order in the page, not in the order you see them)
    return [].slice.call(room.querySelectorAll(".cur-modal-content .cur-zoomable, .cur-modal-content .cur-hot"))
      .map(function (el, i) { var r = el.getBoundingClientRect(); return { el: el, t: r.top, l: r.left, i: i }; })
      .sort(function (a, b) { return Math.abs(a.t - b.t) > 24 ? a.t - b.t : (a.l - b.l) || (a.i - b.i); })
      .map(function (o) { return o.el; });
  }
  function focusCount(f) {
    var list = focusList(f), i = list.indexOf(f.img);
    f.count.textContent = list.length > 1 && i >= 0 ? (i + 1) + " / " + list.length : "";
  }
  function stepFocus(dir) {
    var f = focusState; if (!f || f.closing || f.stepping) return;
    var list = focusList(f), el = list[list.indexOf(f.img) + dir];
    var calm = reduceMotion || !f.big.animate;
    if (!el) { // the end of the topic: a small bump, nothing more
      if (!calm) { settleFocus(f); f.anims = [f.big.animate([{ transform: "none" }, { transform: "translateX(" + dir * 10 + "px)" }, { transform: "none" }], { duration: 280, easing: "ease-out" })]; }
      return;
    }
    f.stepping = true;
    var hot = el.classList.contains("cur-hot"), img = new Image();
    img.onerror = function () { f.stepping = false; };
    img.onload = function () {
      if (focusState !== f || f.closing) { f.stepping = false; return; }
      settleFocus(f);
      var out = calm ? null : f.big.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(" + -dir * 18 + "px)" }], { duration: 150, easing: "ease-in", fill: "both" });
      if (f.note && !calm) f.note.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: "both" });
      function swapIn() {
        if (out) out.cancel();
        // leave its old place on the page, bring the new one into view so a
        // close lands back on it
        f.img.style.visibility = "";
        el.scrollIntoView({ block: "center" });
        var note = el.hasAttribute("data-on-print") ? "" : el.getAttribute("data-note") || "";
        f.noteBox.textContent = note; f.noteBox.hidden = !note; f.rot = tiltOf(el);
        f.noteBox.getAnimations && f.noteBox.getAnimations().forEach(function (a) { a.cancel(); });
        var t = focusTarget(img, note ? f.noteBox : null, hot ? focusRect(el) : null);
        f.big.src = img.src; f.big.alt = hot ? el.getAttribute("aria-label") || "" : el.alt || "";
        f.big.classList.toggle("is-window", hot && !el.classList.contains("cur-print"));
        f.big.classList.toggle("is-print", el.classList.contains("cur-print"));
        f.big.style.cssText = "left:" + t.l + "px;top:" + t.t + "px;width:" + t.w + "px;height:" + t.h + "px";
        if (note) { f.noteBox.style.left = (t.vw - t.noteW) / 2 + "px"; f.noteBox.style.top = (t.t + t.h + 18) + "px"; }
        f.ov.setAttribute("aria-label", f.big.alt || "Image");
        f.t = t; f.img = el; f.note = note ? f.noteBox : null;
        f.srcR = hot ? 0 : parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
        f.toR = hot ? 0 : 14;
        if (!hot || el.hasAttribute("data-on-print")) el.style.visibility = "hidden";
        focusCount(f);
        if (!calm) {
          f.anims = [f.big.animate([{ opacity: 0, transform: "translateX(" + dir * 18 + "px)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: "cubic-bezier(0.22, 0.61, 0.36, 1)" })];
          if (f.note) f.anims.push(f.note.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 60, fill: "backwards" }));
        }
        f.stepping = false;
      }
      if (out) setTimeout(swapIn, 150); else swapIn();
    };
    img.src = hot ? el.getAttribute("data-src") : (el.currentSrc || el.src);
  }
  function restick(doc) { [].forEach.call(doc.querySelectorAll(".cur-print.is-peeled"), function (p) { p.classList.remove("is-peeled"); p.classList.add("is-sticking"); setTimeout(function () { p.classList.remove("is-sticking"); }, 400); }); }
  function settleFocus(f) { f.anims.forEach(function (a) { try { a.finish(); } catch (e) {} }); f.anims = []; }
  function closeFocus() {
    var f = focusState; if (!f) return false;
    if (f.closing) return true; f.closing = true;
    var live = getComputedStyle(f.big), from = { transform: live.transform === "none" ? "none" : live.transform, borderRadius: live.borderTopLeftRadius, opacity: live.opacity };
    var backFrom = getComputedStyle(f.back).opacity;
    f.anims.forEach(function (a) { a.cancel(); }); f.anims = [];
    var r = focusRect(f.img), onScreen = r.width && r.bottom > 0 && r.top < window.innerHeight;
    function done() { f.img.style.visibility = ""; f.ov.remove(); restick(f.ov.ownerDocument); if (focusState === f) focusState = null; try { f.img.focus({ preventScroll: true }); } catch (e) {} }
    if (reduceMotion || !f.big.animate) { done(); return true; }
    var k = r.width / f.t.w;
    var to = onScreen ? { transform: lift(f, r), borderRadius: f.srcR / k + "px", opacity: 1 } : { transform: "translateY(48px) scale(0.94)", borderRadius: f.toR + "px", opacity: 0 };
    var a = f.big.animate([from, to], { duration: 480, easing: springEase(0.36, 480), fill: "both" });
    f.back.animate([{ opacity: backFrom }, { opacity: 0 }], { duration: 300, easing: "ease", fill: "both" });
    [f.close, f.count].concat(f.note ? [f.note] : []).forEach(function (el) { el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], { duration: 140, fill: "both" }); });
    a.onfinish = done;
    return true;
  }
  // drag to dismiss: 1:1 tracking, velocity from the last few moves
  function wireFocusDrag(f) {
    var start = null, hist = [], dragging = false, last = { dx: 0, dy: 0 };
    f.ov.addEventListener("pointerdown", function (e) {
      if (f.closing || e.target.closest(".cur-focus-close")) return;
      settleFocus(f);
      start = { x: e.clientX, y: e.clientY }; hist = [{ y: e.clientY, t: e.timeStamp }]; dragging = false;
      f.ov.setPointerCapture(e.pointerId);
    });
    f.ov.addEventListener("pointermove", function (e) {
      if (!start || f.closing) return;
      var dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!dragging && Math.hypot(dx, dy) < 8) return;
      last = { dx: dx, dy: dy };
      dragging = true;
      hist.push({ y: e.clientY, t: e.timeStamp }); if (hist.length > 5) hist.shift();
      var p = Math.min(1, Math.abs(dy) / (window.innerHeight * 0.5));
      f.big.style.transform = "translate(" + dx + "px, " + dy + "px) scale(" + (1 - p * 0.18) + ")";
      f.back.style.opacity = String(1 - p * 0.85);
      if (f.note) f.note.style.opacity = String(1 - Math.min(1, p * 3));
    });
    function end(e) {
      if (!start) return;
      var was = dragging; start = null; dragging = false;
      if (!was) { if (e.type === "pointerup") closeFocus(); return; }
      // a sideways swipe steps to the next / previous picture
      if (Math.abs(last.dx) > 60 && Math.abs(last.dx) > Math.abs(last.dy) * 1.4) {
        f.big.style.transform = ""; f.back.style.opacity = ""; if (f.note) f.note.style.opacity = "";
        stepFocus(last.dx < 0 ? 1 : -1); return;
      }
      var a = hist[0], b = hist[hist.length - 1], vy = b.t > a.t ? (b.y - a.y) / (b.t - a.t) * 1000 : 0;
      var cur = new DOMMatrixReadOnly(getComputedStyle(f.big).transform);
      var projected = cur.m42 + (vy / 1000) * 0.998 / (1 - 0.998); // where the throw would come to rest
      if (Math.abs(projected) > window.innerHeight * 0.22) { closeFocus(); return; }
      // not far enough: spring home from where it is
      var from = getComputedStyle(f.big).transform;
      f.big.style.transform = ""; f.back.style.opacity = ""; if (f.note) f.note.style.opacity = "";
      f.anims = [f.big.animate([{ transform: from }, { transform: "none" }], { duration: 520, easing: springEase(0.4, 520) })];
    }
    f.ov.addEventListener("pointerup", end);
    f.ov.addEventListener("pointercancel", end);
    f.close.addEventListener("click", function () { closeFocus(); });
  }

  function closeCurModal() {
    var m = document.querySelector(".cur-modal");
    if (!m || m.hidden || m.classList.contains("is-closing")) return;
    if (focusState) { focusState.img.style.visibility = ""; focusState.ov.remove(); focusState = null; }
    m.classList.add("is-closing");
    songStop();
    curTopic = null;
    setRoomHash("");
    roomAnimate(m, false, function () {
      stopRoom(m);
      m.classList.remove("is-closing");
      m.hidden = true; document.body.style.overflow = "";
      var c = m.querySelector(".cur-modal-content"); if (c) c.innerHTML = "";
      var lb = m.querySelector(".cur-label"); if (lb) lb.innerHTML = "";
      var so = m.querySelector(".cur-sources"); if (so) so.hidden = true;
    });
  }
  function buildTOC(modal) {
    var toc = modal.querySelector(".cur-toc"); if (!toc) return;
    var content = modal.querySelector(".cur-modal-content");
    var heads = content ? [].slice.call(content.querySelectorAll(".cur-h")) : [];
    if (heads.length < 1) { toc.hidden = true; toc.innerHTML = ""; return; }
    toc.hidden = false;
    toc.innerHTML = '<div class="cur-toc-label">Contents</div>' + heads.map(function (h) {
      return '<a href="#' + h.id + '" data-sec="' + h.id + '">' + (h.textContent || "") + "</a>";
    }).join("");
    [].forEach.call(toc.querySelectorAll("a"), function (a) {
      a.addEventListener("click", function (e) { e.preventDefault(); var t = document.getElementById(a.dataset.sec); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); });
    });
    var scroller = modal.querySelector(".cur-modal-body");
    if (scroller && "IntersectionObserver" in window) {
      if (modal.__tocObs) modal.__tocObs.disconnect();
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { var id = en.target.id; [].forEach.call(toc.querySelectorAll("a"), function (a) { a.classList.toggle("is-active", a.dataset.sec === id); }); }
        });
      }, { root: scroller, rootMargin: "0px 0px -72% 0px", threshold: 0 });
      heads.forEach(function (h) { obs.observe(h); });
      modal.__tocObs = obs;
    }
  }
  // Mac window chrome, shared with Studio — fetched the first time a topic
  // has a video to frame
  var macwinLoading = null;
  function loadMacWin() {
    if (window.MacWin) return Promise.resolve();
    if (!macwinLoading) macwinLoading = new Promise(function (res, rej) {
      var sc = document.createElement("script"); sc.src = "/assets/macwin.js?v=4";
      sc.onload = res; sc.onerror = function () { macwinLoading = null; rej(); };
      document.head.appendChild(sc);
    });
    return macwinLoading;
  }
  // a board window is MacWin's Preview window baked at 2× around the photo (37pt title bar, 3pt sides,
  // the long side of the photo 720pt): show just the photo, and hand focus mode the same crop
  function developPrints(root) {
    [].forEach.call(root.querySelectorAll(".cur-print-photo img"), function (im) {
      function crop() {
        var nw = im.naturalWidth, nh = im.naturalHeight; if (!nw) return;
        var k = Math.max(nw / 726, nh / 760), e = 5 * k, x = 3 * k + e, y = 37 * k + e, w = nw - 2 * x, h = nh - 40 * k - 2 * e;
        var box = im.parentNode; box.style.aspectRatio = (w / h).toFixed(4);
        im.style.cssText = "width:" + (nw / w * 100) + "%;height:" + (nh / h * 100) + "%;left:" + (-x / w * 100) + "%;top:" + (-y / h * 100) + "%";
        im.classList.add("is-in");
        var card = im.closest(".cur-print");
        (document.fonts && document.fonts.load ? document.fonts.load('40px "My Hand"') : Promise.resolve()).catch(function () {}).then(function () {
          try { polaroid(im, x, y, w, h, card.getAttribute("data-note") || "", function (url) { card.setAttribute("data-src", url); card.setAttribute("data-on-print", ""); }); } catch (err) {}
        });
      }
      if (im.complete && im.naturalWidth) crop(); else im.addEventListener("load", crop, { once: true });
    });
  }
  // a video hangs as a print too: the player on white card, its title written underneath, a strip of tape
  // the print as one picture — white border, the photo, the note in Isaac's hand on the strip below
  function polaroid(im, x, y, w, h, note, done) {
    var pw = Math.round(w), ph = Math.round(h), fr = Math.round(pw * 0.048), bottom = Math.round(pw * 0.21);
    var c = document.createElement("canvas"); c.width = pw + 2 * fr; c.height = ph + fr + bottom;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#fdfcf9"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingQuality = "high"; ctx.drawImage(im, x, y, w, h, fr, fr, pw, ph);
    if (note) {
      var size = Math.round(pw * 0.058), maxW = pw - 8, lines = [], cur = "";
      ctx.font = size + 'px "My Hand", Charter, Georgia, serif'; ctx.fillStyle = "#1f1d20"; ctx.textBaseline = "alphabetic";
      note.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').split(/\s+/).forEach(function (wd) {
        var t = cur ? cur + " " + wd : wd;
        if (cur && ctx.measureText(t).width > maxW) { lines.push(cur); cur = wd; } else cur = t;
      });
      if (cur) lines.push(cur);
      lines.slice(0, 2).forEach(function (ln, k) { ctx.fillText(ln, fr + 4, ph + fr + size * 1.3 + k * size * 1.12); });
    }
    c.toBlob(function (b) { if (b) done(URL.createObjectURL(b)); }, "image/jpeg", 0.92);
  }
  function frameVideos(root) {
    [].forEach.call(root.querySelectorAll("figure[data-win]:not(.is-framed)"), function (fig, i) {
      var media = fig.querySelector("iframe, video"); if (!media) return;
      fig.classList.add("is-framed", "cur-vprint");
      fig.style.setProperty("--tilt", [-0.8, 0.7, -0.5, 0.9][i % 4] + "deg");
      var hole = document.createElement("div"); hole.className = "cur-vprint-hole";
      media.replaceWith(hole); hole.appendChild(media);
      var note = document.createElement("div"); note.className = "cur-vprint-note";
      note.textContent = String(fig.getAttribute("data-win") || "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
      hole.after(note);
      if (media.tagName === "VIDEO" && media.autoplay) media.play().catch(function () {});
    });
  }

  function renderCurTopic(modal) {
    var no = curNo(curTopic);
    modal.querySelector(".cur-label").innerHTML = curLabelHTML(curTopic, false) + curTuneHTML(curTopic.song) + (no ? '<span class="cur-no">' + no + "</span>" : "");
    modal.querySelector(".cur-modal-content").innerHTML = curBlocksHTML(curTopic.blocks);
    frameVideos(modal); developPrints(modal);
    buildTOC(modal);
    renderSources(modal, curTopic.inspiration);
    watchReadToEnd(modal, curTopic.slug);
    if (findAfterOpen && findAfterOpen.slug === curTopic.slug) { var fa = findAfterOpen; findAfterOpen = null; setTimeout(function () { findInRoom(modal, fa, true); }, 760); }
  }
  function htmlEsc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  // the inspiration list, as the exhibition's closing credits card. A line
  // written "Title : Author - Year" reads as a catalogue entry
  // ("Author, Title, Year"); anything else is shown as written.
  function renderSources(modal, text) {
    var box = modal.querySelector(".cur-sources"); if (!box) return;
    var lines = String(text || "").split(/\n+/).map(function (l) { return l.trim(); })
      .filter(function (l) { return l && !/^(inspirations?|sources?)\s*:?$/i.test(l); });
    if (!lines.length) { box.hidden = true; return; }
    box.hidden = false;
    box.querySelector(".cur-sources-list").innerHTML = lines.map(function (l) {
      var m = /^(.+?)\s+:\s+(.+?)\s+[-–—]\s+(\d{4})$/.exec(l), out;
      if (m) out = htmlEsc(m[2]) + ", <em>" + htmlEsc(m[1]) + "</em>, " + m[3];
      else out = htmlEsc(l).replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
      return "<li><span>" + out + "</span></li>";
    }).join("");
  }
  function openCurTopic(slug) {
    var modal = document.querySelector(".cur-modal"); if (!modal) return;
    var reopening = modal.classList.contains("is-closing");
    modal.classList.remove("is-closing");
    modal.dataset.slug = slug;
    applyTone(modal, slug);
    setRoomHash(slug);
    var content = modal.querySelector(".cur-modal-content");
    if (!reopening || !content.innerHTML) {
      modal.querySelector(".cur-label").innerHTML = "";
      modal.querySelector(".cur-sources").hidden = true;
      content.innerHTML = '<p class="cur-loading">' + ui("loading") + "</p>";
      modal.querySelector(".cur-modal-body").scrollTop = 0;
    }
    modal.hidden = false; document.body.style.overflow = "hidden";
    roomAnimate(modal, true);
    var close = modal.querySelector(".cur-modal-close"); if (close) close.focus({ preventScroll: true });
    fetch("/curation/topics/" + slug + ".json", { cache: "no-cache" }).then(function (r) { return r.json(); }).then(function (t) {
      if (modal.dataset.slug !== slug || modal.hidden) return;
      curTopic = t; applyTone(modal, slug); renderCurTopic(modal);
    }).catch(function () { content.innerHTML = '<p class="cur-loading">' + ui("failed") + "</p>"; });
  }
  // "23 October 2026" (or "23 octobre 2026") from the topic's YYYY-MM-DD date
  function curDate(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || "");
    if (!m) return "";
    try {
      return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(siteLang() === "fr" ? "fr-FR" : "en-GB",
        { day: "numeric", month: "long", year: "numeric" });
    } catch (e) { return ""; }
  }
  // a museum label: "Author, / Title, description, date" — one run of text.
  // On the feed the title is the card's button (its ::after stretches over the
  // whole card); in the room it's the dialog's heading.
  function curLabelHTML(t, asButton) {
    var desc = String(loc(t, "desc") || "").trim().replace(/[.,;:]+$/, ""), date = curDate(t.date);
    var tail = [desc, date].filter(Boolean), title = esc(loc(t, "title"));
    // the writer is named in the room, not on the feed's card (as on the Instagram + Reel covers)
    return (asButton ? "" : '<span class="cur-author">' + esc(t.author || "") + ",</span> ")
      // a <button> is always an atomic inline-block (even with all: unset), so a comma
      // after it can't share the title's last line — it goes inside instead
      + (asButton ? '<h2 class="cur-title"><button class="cur-open" type="button">' + title
                    + (tail.length ? '<span aria-hidden="true">,</span>' : "") + "</button>"
                  : '<h2 class="cur-title" id="curRoomTitle">' + title + (tail.length ? "," : ""))
      + "</h2> "
      + (desc ? '<span class="cur-desc">' + esc(desc) + (date ? "," : "") + "</span> " : "")
      + (date ? '<time datetime="' + esc(t.date) + '">' + date + "</time>" : "");
  }
  // the topic's soundtrack (optional): one quiet line at the foot of its label
  function curTuneHTML(song) {
    var sid = song && youtubeId(song.src); if (!sid) return "";
    var st = String(song.title || "").trim() || "Untitled", sa = String(song.artist || "").trim(), fr = siteLang() === "fr";
    return '<div class="cur-tune" data-yt="' + sid + '" data-start="' + (+song.start || 0) + '">'
      + '<button class="cur-song-play" type="button" aria-label="' + htmlEsc((fr ? "Écouter " : "Play ") + st + (sa ? " — " + sa : "")).replace(/"/g, "&quot;") + '">'
      + '<svg class="ic-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.6v12.8c0 .8.9 1.3 1.6.9l10-6.4c.6-.4.6-1.3 0-1.7l-10-6.4c-.7-.5-1.6 0-1.6.8z"/></svg>'
      + '<svg class="ic-pause" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/></svg></button>'
      + '<span class="cur-tune-name">' + htmlEsc(st) + (sa ? '<span class="cur-tune-by"> · ' + htmlEsc(sa) + "</span>" : "") + "</span>"
      + '<span class="cur-song-time" aria-hidden="true"></span></div>'
      + '<span class="cur-song-bar" aria-hidden="true"><span></span></span>';
  }
  function curCardText(t) { return curLabelHTML(t, true); }
  // the hand-drawn +, blind-embossed into the label's bottom-left corner
  var CUR_MARK_SVG = '<span class="cur-mark" aria-hidden="true"><i></i></span>';
  function curFoot(t) {
    var no = curNo(t);
    return '<div class="cur-foot">' + CUR_MARK_SVG + (no ? '<span class="cur-no">' + no + "</span>" : "") + "</div>";
  }
  function curThemes(t) { return ((t && t.themes) || []).filter(Boolean); }
  function curCard(t) {
    // with a tray, its frame is laid out at once and the photo fades into it once it's cut out of
    // its window — never the raw window first
    var tray = t.cover && TRAYS[TRAY], cover = t.cover ? '<img src="' + esc(t.cover) + '" alt="" loading="lazy">' : "<span>no image</span>";
    return '<article class="cur-card" data-slug="' + esc(t.slug) + '">'
      + '<div class="cur-sheet"><div class="cur-text">' + curCardText(t) + "</div>" + curFoot(t) + "</div>"
      + '<div class="cur-tray"><div class="cur-well">' + (tray ? '<div class="cur-media tray-art">' + tray(t, TRAY_WAIT) + "</div>"
        : '<div class="cur-media' + (t.cover ? " has-cover" : " cur-ph") + '">' + cover + "</div>") + "</div></div>"
      + "</article>";
  }
  function curEmptyHTML() {
    return '<div class="cur-empty"><p class="cur-empty-title">' + ui("emptyT") + '</p><p class="cur-empty-sub">' + ui("emptyS") + "</p></div>";
  }
  // ---- the cover tray, ten ways (trying them: /curation/?tray=<name>; "plate" is the photo resting in its well)
  var TRAY = (new URLSearchParams(location.search).get("tray") || "frame").toLowerCase();
  var topicCache = {}, bareCache = {};
  function topicData(slug) {
    return topicCache[slug] || (topicCache[slug] = fetch("/curation/topics/" + encodeURIComponent(slug) + ".json", { cache: "no-cache" }).then(function (r) { return r.json(); }).catch(function () { return {}; }));
  }
  // a board window (MacWin's Preview window baked at 2×) → just its photo, as a blob URL
  function bareURL(src) {
    if (!/\/board-\d+-\d+\.png($|\?)/.test(src)) return Promise.resolve(src);
    return bareCache[src] || (bareCache[src] = new Promise(function (res) {
      var im = new Image(); im.onload = function () {
        var nw = im.naturalWidth, nh = im.naturalHeight, k = Math.max(nw / 726, nh / 760), e = 5 * k, x = 3 * k + e, y = 37 * k + e, w = nw - 2 * x, h = nh - 40 * k - 2 * e;
        var c = document.createElement("canvas"); c.width = Math.round(Math.min(w, 900)); c.height = Math.round(c.width * h / w);
        c.getContext("2d").drawImage(im, x, y, w, h, 0, 0, c.width, c.height);
        c.toBlob(function (b) { res(b ? URL.createObjectURL(b) : src); }, "image/jpeg", 0.9);
      };
      im.onerror = function () { res(src); }; im.src = src;
    }));
  }
  // the topic's photographs: the cover when it is one, then every picture on its boards — only as
  // many as the tray shows (one for most; when that one is known from the index, no topic fetch)
  function topicPhotos(t, need) {
    var first = t.thumb || t.feed || (/\.(jpe?g|webp)($|\?)/i.test(t.cover || "") ? t.cover : "");   // thumb: the small JPEG Studio makes
    if (need === 1 && first) return Promise.all([bareURL(first)]);
    return topicData(t.slug).then(function (d) {
      var list = [];
      if (t.thumb || t.feed || d.feed) list.push(t.thumb || t.feed || d.feed);   // chosen in Studio
      if (/\.(jpe?g|webp)($|\?)/i.test(t.cover || "") && list.indexOf(t.cover) < 0) list.push(t.cover);
      (d.blocks || []).forEach(function (b) {
        if (b.type !== "image") return;
        (b.board && b.board.items && b.board.items.length ? b.board.items.map(function (it) { return it.src; }) : [b.src]).forEach(function (u) { if (u && list.indexOf(u) < 0) list.push(u); });
      });
      if (!list.length && t.cover) list.push(t.cover);
      return Promise.all(list.slice(0, need || 6).map(bareURL));
    });
  }
  var TRAY_WAIT = [""];                            // a tray drawn before its photos are ready: empty <img>s, filled in order
  function trayImg(u) { return u ? '<img src="' + esc(u) + '" alt="">' : '<img alt="">'; }
  function trayPrint(u, cls, tilt, tape, note) {
    return '<span class="tp ' + (cls || "") + ' tape-' + (tape || "top") + '" style="--tilt:' + (tilt || 0) + 'deg"><span class="tp-in"><span class="tp-ph">' + trayImg(u) + "</span>"
      + '<span class="tp-note">' + htmlEsc(note || "") + "</span></span></span>";
  }
  var TRAYS = {
    // one print, taped, the topic's name written on it
    print: function (t, p) { return trayPrint(p[0], "tp-one", -2.4, "top", loc(t, "title")); },
    // one print hung on a pin; it swings a little on hover
    pin: function (t, p) { return '<span class="tp-pinwrap">' + trayPrint(p[0], "tp-one tp-pinned", 0, "none", loc(t, "title")) + '<i class="tp-pin"></i></span>'; },
    // a museum frame: thin black moulding, a wide white mat, hung on the wall of the well
    frame: function (t, p) { return '<span class="tf-frame"><span class="tf-mat">' + trayImg(p[0]) + "</span></span>"; },
    // a print in a frame: the polaroid itself, taped onto the mat behind glass
    framedprint: function (t, p) { return '<span class="tf-frame tf-deep"><span class="tf-mat tf-mat-print">' + trayPrint(p[0], "tp-inframe", -1.6, "top", loc(t, "title")) + '</span><span class="tf-glass"></span></span>'; },
    // a darkroom line: prints drying on a string, held by wooden pegs
    line: function (t, p) {
      var q = [0, 1, 2].map(function (k) { return p[k % p.length]; });
      return '<span class="tl-line"></span>' + trayPrint(q[0], "tl-p tl-p1", -3, "none") + trayPrint(q[1], "tl-p tl-p2", 2.5, "none") + trayPrint(q[2], "tl-p tl-p3", -1.5, "none")
        + '<i class="tl-peg tl-g1"></i><i class="tl-peg tl-g2"></i><i class="tl-peg tl-g3"></i>';
    },
    // a photo book: cloth cover, the photograph tipped in, the title stamped below
    book: function (t, p) { return '<span class="tk-book"><span class="tk-spine"></span><span class="tk-tip">' + trayImg(p[0]) + '</span><span class="tk-title">' + htmlEsc(loc(t, "title")) + '</span><span class="tk-sub">' + htmlEsc(t.author || "") + "</span></span>"; },
    // the museum wall: a framed photograph, its small label beside it — as in the room
    museum: function (t, p) {
      return '<span class="tm-wall"><span class="tf-frame tm-frame"><span class="tf-mat">' + trayImg(p[0]) + '</span></span><span class="tm-label"><b>' + htmlEsc(t.author || "") + ',</b> ' + htmlEsc(loc(t, "title"))
        + (loc(t, "desc") ? ", " + htmlEsc(String(loc(t, "desc"))) : "") + '<i>' + htmlEsc(curNo(t) || "") + "</i></span></span>";
    },
    // a lightbox: three slides lit from below
    lightbox: function (t, p) {
      return '<span class="tx-box">' + [0, 1, 2].map(function (k) { return '<span class="tx-slide tx-s' + (k + 1) + '"><span class="ts-win">' + trayImg(p[k % p.length]) + "</span></span>"; }).join("") + "</span>";
    }
  };
  var TRAY_NEED = { line: 3, lightbox: 3 };       // photos each tray shows; the rest show one
  function dressTrays(root) {
    if (!TRAYS[TRAY]) return;
    document.body.classList.add("tray-" + TRAY);
    function dress(card) {
      var t = (curList || []).filter(function (x) { return x.slug === card.dataset.slug; })[0], art = card.querySelector(".tray-art");
      if (!t || !art) return;
      topicPhotos(t, TRAY_NEED[TRAY] || 1).then(function (p) {
        if (!p.length) p = [t.cover];
        [].forEach.call(art.querySelectorAll("img"), function (im, k) {
          im.onload = function () { im.classList.add("is-in"); };
          im.src = p[k % p.length];
        });
      });
    }
    // the cards on screen first: their photos aren't held up by the ones further down
    var cards = root.querySelectorAll(".cur-card");
    if (!("IntersectionObserver" in window)) { [].forEach.call(cards, dress); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); dress(e.target); } });
    }, { rootMargin: "200px 0px" });
    [].forEach.call(cards, function (card) { io.observe(card); });
  }
  function initCuration() {
    var feed = document.querySelector("[data-curation]");
    if (!feed || feed.dataset.loaded) return;
    feed.dataset.loaded = "1";
    fetch("/curation/topics/index.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : []; }).then(function (list) {
      // newest catalogue number first (the index keeps publish order, so a
      // re-published topic would otherwise jump to the top); unnumbered first
      curList = (list || []).slice().sort(function (a, b) { return (+b.no || 1e9) - (+a.no || 1e9); });
      searchData = null; curFilter = "";
      if (!curList.length) { feed.insertAdjacentHTML("beforeend", curEmptyHTML()); return; }
      feed.insertAdjacentHTML("beforeend", curList.map(curCard).join(""));
      dressTrays(feed);
      renderFilter();
      // after the grid, not in it, so a short row of cards stays centred
      feed.insertAdjacentHTML("afterend", '<section class="cur-next" aria-label="Next topic">' + curNextHTML() + "</section>");
      loadUpcoming();
      openFromHash();
    }).catch(function () { curList = []; feed.insertAdjacentHTML("beforeend", curEmptyHTML()); });
  }
  // deep links: /curation/#slug opens that topic (out of its tray, once the
  // table is laid out). While a room is open the address shows the topic's own
  // page, /curation/<slug>/ — the one carrying its link preview — so a link
  // copied from the address bar previews like the Share button's; that page
  // sends people back here as #slug. No history entries are added, so Back
  // still leaves the page as before
  function hashSlug() { return decodeURIComponent((location.hash || "").slice(1)); }
  function openFromHash() {
    var slug = hashSlug();
    if (!slug || !curList || !document.querySelector(".curation-frame")) return;
    if (!curList.some(function (x) { return x.slug === slug; })) return;
    var m = document.querySelector(".cur-modal");
    if (m && !m.hidden && m.dataset.slug === slug) return;
    requestAnimationFrame(function () { openCurTopic(slug); });
  }
  function setRoomHash(slug) {
    if (!document.querySelector(".curation-frame")) return;
    var url = "/curation/" + (slug ? encodeURIComponent(slug) + "/" : "") + location.search;
    try { history.replaceState(history.state, "", url); } catch (e) {}
  }
  window.addEventListener("hashchange", openFromHash);
  // re-render the curation feed + open topic in the current language
  function applyCurLang(touched) {
    var frame = document.querySelector(".curation-frame"); if (!frame) return;
    if (curList) {
      frame.querySelectorAll(".cur-card").forEach(function (card) {
        var t = curList.filter(function (x) { return x.slug === card.dataset.slug; })[0];
        var box = card.querySelector(".cur-text");
        if (t && box) { box.innerHTML = curCardText(t); touched.push(box); }
        var no = card.querySelector(".cur-no"); if (t && no) no.textContent = curNo(t);
      });
      frame.querySelectorAll(".cur-card .cur-foot").forEach(function (f) {
        var t = curList.filter(function (x) { return x.slug === f.closest(".cur-card").dataset.slug; })[0];
        if (t) f.outerHTML = curFoot(t);
      });
      var nx = frame.querySelector(".cur-next"); if (nx) { nx.innerHTML = curNextHTML(); touched.push(nx); }
      renderFilter(frame.querySelector("[data-curation]")); touched.push(frame.querySelector(".cur-sub"));
      if (searchEl) { searchEl.remove(); searchEl = null; }
      radioPaint();
      var empty = frame.querySelector(".cur-empty"); if (empty) { empty.outerHTML = curEmptyHTML(); touched.push(frame.querySelector(".cur-empty")); }
    }
    var modal = frame.querySelector(".cur-modal");
    if (modal && !modal.hidden && curTopic) { renderCurTopic(modal); touched.push(modal.querySelector(".cur-modal-panel")); }
  }

  // ---- themes: the header's own line is the filter — "An ongoing curation of everything ▾";
  // the last word opens a small menu of themes, and becomes the one picked ----
  var curFilter = "", curMenu = null;
  var CARET = '<svg class="cur-caret" viewBox="0 0 10 10" aria-hidden="true"><path d="M2.2 3.8 5 6.6l2.8-2.8" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function allThemes() {
    var seen = {}, out = [];
    (curList || []).forEach(function (t) {
      curThemes(t).forEach(function (x) { var k = x.toLowerCase(); if (!seen[k]) { seen[k] = 1; out.push(x); } });
    });
    return out;
  }
  function renderFilter() {
    var sub = document.querySelector(".curation-frame .cur-sub"); if (!sub) return;
    var th = allThemes(), fr = siteLang() === "fr", base = fr ? "Une curation en cours" : "An ongoing curation";
    if (curFilter && !th.some(function (x) { return x.toLowerCase() === curFilter; })) curFilter = "";
    if (!th.length) { sub.textContent = base; return; }
    var word = curFilter || (fr ? "tout" : "everything");
    sub.innerHTML = htmlEsc(base) + (fr ? " : " : " of ")
      + '<button class="cur-pick" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="' + (fr ? "Thème : " : "Theme: ") + htmlEsc(word) + '">'
      + "<span>" + htmlEsc(word) + "</span>" + CARET + "</button>";
    applyFilter(false);
  }
  function applyFilter(animate) {
    [].forEach.call(document.querySelectorAll(".curation .cur-card"), function (card) {
      var t = (curList || []).filter(function (x) { return x.slug === card.dataset.slug; })[0];
      var on = !curFilter || (t && curThemes(t).some(function (x) { return x.toLowerCase() === curFilter; }));
      card.hidden = !on;
      if (on && animate && !reduceMotion) { card.classList.remove("is-refound"); void card.offsetWidth; card.classList.add("is-refound"); }
    });
  }
  function setFilter(key) {
    if (key === curFilter) return;
    curFilter = key;
    renderFilter(); applyFilter(true);
    var w = document.querySelector(".cur-pick span");
    if (w && !reduceMotion) { w.classList.remove("lang-in"); void w.offsetWidth; w.classList.add("lang-in"); }
    if (window.scrollY > 40) window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    try { if (key && window.umami && window.umami.track) window.umami.track("theme-filter", { theme: key }); } catch (e) {}
  }
  // the menu: a small native-looking list under the word, a checkmark on the current choice
  function openThemeMenu(btn) {
    closeThemeMenu();
    var fr = siteLang() === "fr", th = allThemes();
    var items = [["", fr ? "tout" : "everything"]].concat(th.map(function (x) { return [x.toLowerCase(), x.toLowerCase()]; }));
    var m = document.createElement("div"); m.className = "cur-menu"; m.setAttribute("role", "menu");
    m.innerHTML = items.map(function (it, i) {
      return (i === 1 ? '<div class="cur-menu-sep" role="separator"></div>' : "")
        + '<button class="cur-menu-item" type="button" role="menuitemradio" aria-checked="' + (it[0] === curFilter) + '" data-theme="' + htmlEsc(it[0]).replace(/"/g, "&quot;") + '">' + htmlEsc(it[1]) + "</button>";
    }).join("");
    document.body.appendChild(m);
    var b = btn.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(window.innerWidth - m.offsetWidth - 8, b.left - 14)) + "px";
    m.style.top = (b.bottom + 6) + "px";
    btn.setAttribute("aria-expanded", "true");
    curMenu = { el: m, btn: btn };
    requestAnimationFrame(function () { m.classList.add("is-open"); });
    var cur = m.querySelector('[aria-checked="true"]') || m.querySelector(".cur-menu-item"); cur.focus({ preventScroll: true });
    m.addEventListener("click", function (e) { var it = e.target.closest(".cur-menu-item"); if (!it) return; closeThemeMenu(true); setFilter(it.getAttribute("data-theme") || ""); });
    m.addEventListener("pointermove", function (e) { var it = e.target.closest(".cur-menu-item"); if (it && document.activeElement !== it) it.focus({ preventScroll: true }); });
    m.addEventListener("keydown", function (e) {
      var list = [].slice.call(m.querySelectorAll(".cur-menu-item")), i = list.indexOf(document.activeElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); list[(i + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length].focus(); }
      else if (e.key === "Home") { e.preventDefault(); list[0].focus(); }
      else if (e.key === "End") { e.preventDefault(); list[list.length - 1].focus(); }
      else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); closeThemeMenu(true); }
    });
  }
  function closeThemeMenu(refocus) {
    var c = curMenu; if (!c) return; curMenu = null;
    c.btn.setAttribute("aria-expanded", "false");
    c.el.classList.remove("is-open");
    setTimeout(function () { c.el.remove(); }, reduceMotion ? 0 : 140);
    if (refocus && document.contains(c.btn)) c.btn.focus({ preventScroll: true });
  }
  document.addEventListener("pointerdown", function (e) { if (curMenu && !curMenu.el.contains(e.target) && !curMenu.btn.contains(e.target)) closeThemeMenu(false); }, true);
  window.addEventListener("scroll", function () { if (curMenu) closeThemeMenu(false); }, { passive: true });
  window.addEventListener("resize", function () { if (curMenu) closeThemeMenu(false); });

  // ---- the last card on the table: the next number, and where to follow it ----
  var upcoming = null, upcomingNo = 0;             // the next scheduled topic's day (and number), when there is one
  var RSS_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5 11a8 8 0 0 1 8 8"/><path d="M5 5a14 14 0 0 1 14 14"/><circle cx="5.5" cy="18.5" r="1.3" fill="currentColor" stroke="none"/></svg>';
  var READ_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9 4.5v15"/></svg>';
  function nextNo() { var m = 0; (curList || []).forEach(function (t, i) { m = Math.max(m, +t.no || ((curList || []).length - i)); }); return m + 1; }
  function curNextHTML() {
    var fr = siteLang() === "fr", n = (fr ? "N° " : "No. ") + ("00" + (upcoming && upcomingNo || nextNo())).slice(-3);
    var when = upcoming ? '<span class="cur-nowrap">' + curDate(upcoming) + "</span>" : "";
    var head = when ? (fr ? n + " arrive le " + when + "." : n + " arrives on " + when + ".")
                    : (fr ? n + " est en cours d’écriture." : n + " is being written.");
    return '<div class="cur-next-card">'
      + '<p class="cur-next-title">' + head + "</p>"
      + '<p class="cur-next-sub">' + (fr ? "Pour le lire le jour de sa sortie :" : "Read it the day it’s out:") + "</p>"
      + '<div class="cur-next-links">'
      + '<a class="cur-next-link cur-next-rss" href="/curation/feed.xml" title="' + (fr ? "Copier l’adresse du flux" : "Copy the feed address") + '">' + RSS_SVG + "<span>" + (fr ? "Flux RSS" : "RSS feed") + "</span></a>"
      + '<a class="cur-next-link" href="/reed/">' + READ_SVG + "<span>" + (fr ? "Dans Reed" : "In Reed") + "</span></a>"
      + "</div>"
      + '<div class="cur-foot">' + CUR_MARK_SVG + '<span class="cur-no">' + n + "</span></div></div>";
  }
  // the RSS pill copies the feed's address (that's what a reader app wants) and says so, in place
  var CHECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function copyFeed(a) {
    var url = location.origin + "/curation/feed.xml", fr = siteLang() === "fr";
    function said() {
      clearTimeout(a.__t);
      if (!a.__label) a.__label = a.innerHTML;
      a.innerHTML = CHECK_SVG + "<span>" + (fr ? "Lien copié" : "Copied") + "</span>";
      a.classList.add("is-copied");
      if (!reduceMotion) { a.classList.remove("lang-in"); void a.offsetWidth; a.classList.add("lang-in"); }
      a.__t = setTimeout(function () { a.innerHTML = a.__label; a.__label = null; a.classList.remove("is-copied"); }, 1800);
    }
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(said, function () { window.prompt(fr ? "Copier l’adresse du flux" : "Copy the feed address", url); });
    try { if (window.umami && window.umami.track) window.umami.track("rss-copy"); } catch (e) {}
  }
  function loadUpcoming() {
    fetch("/curation/topics/scheduled.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : []; }).then(function (list) {
      var now = Date.now(), soon = (list || []).map(function (s) { return s && s.publishAt; })
        .filter(function (a) { return a && Date.parse(a) > now; }).sort(function (a, b) { return Date.parse(a) - Date.parse(b); })[0];
      if (!soon) return;
      var s = list.filter(function (x) { return x.publishAt === soon; })[0];
      upcoming = soon.slice(0, 10); upcomingNo = s && s.entry && +s.entry.no || 0;
      var nx = document.querySelector(".cur-next"); if (nx) nx.innerHTML = curNextHTML();
    }).catch(function () {});
  }

  // ---- reading to the end: one quiet analytics event per topic, so Studio can
  // tell how many readers made it past the last picture ----
  var readSent = {};
  function watchReadToEnd(modal, slug) {
    if (modal.__readObs) { modal.__readObs.disconnect(); modal.__readObs = null; }
    var scroller = modal.querySelector(".cur-modal-body"), art = modal.querySelector(".cur-article");
    if (readSent[slug] || !scroller || !art || !("IntersectionObserver" in window)) return;
    var mark = art.querySelector(".cur-read-mark");
    if (!mark) { mark = document.createElement("i"); mark.className = "cur-read-mark"; mark.setAttribute("aria-hidden", "true"); art.appendChild(mark); }
    var obs = new IntersectionObserver(function (es) {
      if (readSent[slug] || !es.some(function (e) { return e.isIntersecting; })) return;
      readSent[slug] = true; obs.disconnect();
      try { if (window.umami && window.umami.track) window.umami.track("topic-read", { slug: slug }); } catch (e) {}
    }, { root: scroller, threshold: 0 });
    modal.__readObs = obs;
    // a real read takes a while: a short topic that fits at once doesn't count straight away
    setTimeout(function () { if (modal.__readObs === obs && modal.dataset.slug === slug && !modal.hidden) obs.observe(mark); }, 4000);
  }

  // ---- search (⌘K): titles, text, sources and picture notes of every topic ----
  var findAfterOpen = null, searchEl = null, searchSel = 0, searchHits = [], searchData = null, searchTimer = 0;
  var SEARCH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>';
  function fold(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function textOf(html) { return new DOMParser().parseFromString(String(html || ""), "text/html").body.textContent.replace(/\s+/g, " ").trim(); }
  function paragraphsOf(html) {
    return String(html || "").split(/<\/?div[^>]*>|<\/?p[^>]*>|<br\s*\/?>/i).map(textOf).filter(Boolean);
  }
  function searchLoad() {
    if (!searchData) searchData = Promise.all((curList || []).map(function (t) {
      return topicData(t.slug).then(function (d) { return { t: t, d: d || {} }; });
    }));
    return searchData;
  }
  function snippet(text, fq) {
    var i = fold(text).indexOf(fq); if (i < 0) return htmlEsc(text.slice(0, 120));
    var a = Math.max(0, i - 48), b = Math.min(text.length, i + fq.length + 72);
    return (a ? "…" : "") + htmlEsc(text.slice(a, i)) + "<mark>" + htmlEsc(text.slice(i, i + fq.length)) + "</mark>" + htmlEsc(text.slice(i + fq.length, b)) + (b < text.length ? "…" : "");
  }
  function searchUI() {
    if (searchEl) return searchEl;
    var fr = siteLang() === "fr";
    searchEl = document.createElement("div");
    searchEl.className = "cur-search"; searchEl.hidden = true;
    searchEl.innerHTML = '<div class="cur-search-backdrop"></div><div class="cur-search-panel" role="dialog" aria-modal="true" aria-label="' + (fr ? "Rechercher" : "Search") + '">'
      + '<label class="cur-search-field">' + SEARCH_SVG + '<input type="text" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="curSearchList" /><kbd>esc</kbd></label>'
      + '<div class="cur-search-results" id="curSearchList" role="listbox"></div></div>';
    document.body.appendChild(searchEl);
    var input = searchEl.querySelector("input");
    input.addEventListener("input", function () { clearTimeout(searchTimer); searchTimer = setTimeout(function () { runSearch(input.value); }, 70); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeSearch(); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); moveSel(e.key === "ArrowDown" ? 1 : -1); return; }
      if (e.key === "Enter") { e.preventDefault(); if (searchHits[searchSel]) searchGo(searchHits[searchSel]); }
    });
    searchEl.querySelector(".cur-search-backdrop").addEventListener("click", closeSearch);
    var list = searchEl.querySelector(".cur-search-results");
    list.addEventListener("click", function (e) { var it = e.target.closest(".cur-sr"); if (it) searchGo(searchHits[+it.getAttribute("data-i")]); });
    list.addEventListener("pointermove", function (e) { var it = e.target.closest(".cur-sr"); if (it && +it.getAttribute("data-i") !== searchSel) { searchSel = +it.getAttribute("data-i"); paintSel(false); } });
    return searchEl;
  }
  function openSearch() {
    if (!curList || !document.querySelector(".curation-frame")) return;
    var el = searchUI(), fr = siteLang() === "fr", input = el.querySelector("input");
    input.placeholder = fr ? "Chercher un sujet, un passage, une source, une image" : "Search topics, words, sources, pictures";
    el.hidden = false;
    requestAnimationFrame(function () { el.classList.add("is-open"); });
    input.value = ""; runSearch(""); input.focus();
    try { if (window.umami && window.umami.track) window.umami.track("search-open"); } catch (e) {}
  }
  function closeSearch() {
    if (!searchEl || searchEl.hidden) return;
    searchEl.classList.remove("is-open");
    setTimeout(function () { if (!searchEl.classList.contains("is-open")) searchEl.hidden = true; }, reduceMotion ? 0 : 180);
  }
  function moveSel(d) { if (!searchHits.length) return; searchSel = (searchSel + d + searchHits.length) % searchHits.length; paintSel(true); }
  function paintSel(scroll) {
    [].forEach.call(searchEl.querySelectorAll(".cur-sr"), function (it) {
      var on = +it.getAttribute("data-i") === searchSel;
      it.classList.toggle("is-sel", on); it.setAttribute("aria-selected", String(on));
      if (on && scroll) it.scrollIntoView({ block: "nearest" });
    });
  }
  function runSearch(q) {
    var fq = fold(q.trim()), fr = siteLang() === "fr";
    searchLoad().then(function (docs) {
      if (!searchEl || fold(searchEl.querySelector("input").value.trim()) !== fq) return; // typed on since
      var groups = { radio: [], topic: [], text: [], source: [], pic: [] };
      // the radio lives here: offered first on an empty search or when asked for, and any song plays from it
      var on = radio && radio.tracks.length, playing = on && radio.playing, cur = on ? radio.tracks[radio.i] : null;
      if (!fq || /^(r|ra|rad|radi|radio|m|mu|mus|musi|music|musiq|musique|s|so|son|song|songs|ch|cha|chan|chanson|chansons|p|pl|pla|play|ec|eco|ecou|ecout|ecoute|ecouter|l|li|lis|list|liste|listen|playlist|so|sou|soun|sound|soundtrack|soundtracks)$/.test(fq.replace(/\s+/g, "")))
        groups.radio.push({ kind: "radio", main: fr ? "Radio curation" : "Curation radio",
          sub: cur ? (playing ? (fr ? "En cours : " : "Playing: ") : (fr ? "En pause : " : "Paused: ")) + cur.title + (cur.artist ? " · " + cur.artist : "") + " — " + (playing ? (fr ? "Entrée pour mettre en pause" : "Return to pause") : (fr ? "Entrée pour reprendre" : "Return to resume"))
            : (fr ? "La chanson de chaque sujet, l’une après l’autre" : "Every topic’s song, one after another"),
          art: cur ? cur.art : "" });
      docs.forEach(function (x) {
        var t = x.t, d = x.d, title = loc(t, "title");
        var song = d.song ? [d.song.title, d.song.artist].filter(Boolean).join(" — ") : "";
        if (!fq) { groups.topic.push({ kind: "topic", t: t, sub: [curNo(t), loc(t, "desc")].filter(Boolean).join(" · ") }); return; }
        if (song && youtubeId(d.song.src) && fold(song).indexOf(fq) >= 0)
          groups.radio.push({ kind: "radio", slug: t.slug, main: (fr ? "Écouter " : "Play ") + song, sub: (fr ? "Radio curation · dans " : "Curation radio · from ") + title, art: d.song.art || t.thumb || t.feed || "" });
        var meta = [title, loc(t, "desc"), t.author, curThemes(t).join(" "), song].filter(Boolean).join(" · ");
        if (fold(meta).indexOf(fq) >= 0) groups.topic.push({ kind: "topic", t: t, subHTML: snippet(meta, fq) });
        (d.blocks || []).forEach(function (b) {
          var paras = [];
          if (b.type === "text") paras = paragraphsOf(loc(b, "html"));
          else if (b.type === "quote") paras = [textOf(loc(b, "text")), String(loc(b, "cite") || "")];
          else if (b.type === "hand" || b.type === "sign") paras = [String(loc(b, "text") || "")];
          else if (b.type === "video") paras = [textOf(loc(b, "caption"))];
          paras.forEach(function (p) { if (p && fold(p).indexOf(fq) >= 0) groups.text.push({ kind: "text", t: t, text: p, q: q.trim() }); });
          if (b.type === "image") {
            var pics = b.board && b.board.items && b.board.items.length ? b.board.items.map(function (it) { return { src: it.src, words: [loc(it, "note"), it.name].filter(Boolean).join(" · ") }; })
              : [{ src: b.src, words: [textOf(loc(b, "caption")), loc(b, "note"), loc(b, "alt")].filter(Boolean).join(" · ") }];
            pics.forEach(function (p) { if (p.words && fold(p.words).indexOf(fq) >= 0) groups.pic.push({ kind: "pic", t: t, src: p.src, text: p.words, q: q.trim() }); });
          }
        });
        String(d.inspiration || "").split(/\n+/).map(function (l) { return l.trim(); }).filter(function (l) { return l && !/^(inspirations?|sources?)\s*:?$/i.test(l); })
          .forEach(function (l) { if (fold(l).indexOf(fq) >= 0) groups.source.push({ kind: "source", t: t, text: l, q: q.trim() }); });
      });
      var LIM = { radio: 4, topic: 12, text: 6, source: 5, pic: 6 };
      var NAMES = fr ? { radio: "Radio", topic: "Sujets", text: "Dans le texte", source: "Sources", pic: "Images" } : { radio: "Radio", topic: "Topics", text: "In the text", source: "Sources", pic: "Pictures" };
      searchHits = []; var html = "";
      ["radio", "topic", "text", "source", "pic"].forEach(function (k) {
        var g = groups[k].slice(0, LIM[k]); if (!g.length) return;
        html += '<div class="cur-sr-group">' + NAMES[k] + "</div>";
        g.forEach(function (h) {
          var i = searchHits.push(h) - 1, radioHit = h.kind === "radio";
          var thumb = radioHit ? h.art : h.kind === "pic" ? h.src : (h.t.thumb || h.t.feed || "");
          var main = radioHit ? htmlEsc(h.main) : h.kind === "topic" ? htmlEsc(loc(h.t, "title")) : snippet(h.text, fq);
          var sub = radioHit ? htmlEsc(h.sub) : h.kind === "topic" ? (h.subHTML || htmlEsc(h.sub || "")) : htmlEsc(loc(h.t, "title"));
          html += '<button class="cur-sr cur-sr-' + h.kind + '" type="button" role="option" data-i="' + i + '">'
            + '<span class="cur-sr-thumb">' + (thumb ? '<img src="' + esc(thumb) + '" alt="" loading="lazy">' : radioHit ? RADIO_GLYPH : "") + "</span>"
            + '<span class="cur-sr-text"><span class="cur-sr-main">' + main + '</span><span class="cur-sr-sub">' + sub + "</span></span></button>";
        });
      });
      if (!html) html = '<p class="cur-sr-none">' + (fr ? "Rien trouvé pour « " : "Nothing found for “") + htmlEsc(q.trim()) + (fr ? " »." : "”.") + "</p>";
      searchEl.querySelector(".cur-search-results").innerHTML = html;
      searchSel = 0; paintSel(false);
    });
  }
  function searchGo(hit) {
    if (!hit) return;
    if (hit.kind === "radio") { closeSearch(); radioStart(hit.slug); return; }
    closeSearch();
    var slug = hit.t.slug, fa = hit.kind === "topic" ? null : { slug: slug, kind: hit.kind, text: hit.text, q: hit.q, src: hit.src };
    var m = document.querySelector(".cur-modal");
    if (m && !m.hidden && !m.classList.contains("is-closing") && m.dataset.slug === slug && curTopic) { if (fa) findInRoom(m, fa); return; }
    findAfterOpen = fa;
    if (curFilter) setFilter("");                   // the card it grows out of must be on the table
    if (m && !m.hidden) { closeCurModal(); setTimeout(function () { openCurTopic(slug); }, reduceMotion ? 220 : 600); }
    else openCurTopic(slug);
  }
  function findInRoom(modal, fa, jump) {
    var root = modal.querySelector(".cur-article"); if (!root) return;
    var el = null, fq = fold(fa.q);
    if (fa.kind === "pic") {
      [].some.call(root.querySelectorAll("img"), function (im) { if (im.getAttribute("src") === fa.src) { el = im.closest(".cur-print, figure") || im; return true; } return false; });
    }
    if (!el) {
      var sel = fa.kind === "source" ? ".cur-sources li" : "p, h3, blockquote, figcaption, .cur-vprint-note, .cur-print-note, .cur-sources li";
      [].some.call(root.querySelectorAll(sel), function (n) { if (fold(n.textContent).indexOf(fq) >= 0) { el = n; return true; } return false; });
    }
    if (!el) return;
    var sc = modal.querySelector(".cur-modal-body"), sb = sc.getBoundingClientRect(), eb = el.getBoundingClientRect();
    sc.scrollTo({ top: sc.scrollTop + eb.top - sb.top - Math.max(80, (sc.clientHeight - eb.height) / 2), behavior: reduceMotion || jump ? "auto" : "smooth" });
    el.classList.remove("cur-found"); void el.offsetWidth; el.classList.add("cur-found");
    setTimeout(function () { el.classList.remove("cur-found"); }, 2600);
  }

  // ---- Curation radio: every topic's soundtrack, one after another, in a small
  // player that stays put while you move between rooms and pages ----
  var radio = null;
  function radioTracks() {
    return searchLoad().then(function (docs) {
      return docs.map(function (x) {
        var s = x.d.song || (x.d.blocks || []).filter(function (b) { return b.type === "song"; })[0], id = s && youtubeId(s.src);
        return id ? { slug: x.t.slug, t: x.t, id: id, start: +s.start || 0, title: String(s.title || "").trim() || "Untitled", artist: String(s.artist || "").trim(), art: s.art || x.t.thumb || x.t.feed || "" } : null;
      }).filter(Boolean);
    });
  }
  var RADIO_GLYPH = '<svg class="cur-sr-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V6l11-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>';
  function radioStart(slug) {
    if (radio && radio.tracks.length) {
      var k = slug ? radio.tracks.map(function (x) { return x.slug; }).indexOf(slug) : -1;
      if (k >= 0 && k !== radio.i) radioLoad(k); else if (k < 0 || !radio.playing) radioToggle();
      return;
    }
    if (radio) return;                             // still gathering the songs
    radio = { tracks: [], i: 0, playing: false, fails: 0 };
    radioTracks().then(function (tracks) {
      if (!radio) return;
      if (!tracks.length) { radio = null; return; }
      radio.tracks = tracks;
      // start with the open room's song, else the newest topic's
      var m = document.querySelector(".cur-modal"), open = slug || (m && !m.hidden ? m.dataset.slug : "");
      var at = Math.max(0, tracks.map(function (x) { return x.slug; }).indexOf(open));
      radioBuild(); radioLoad(at);
      try { if (window.umami && window.umami.track) window.umami.track("radio-play"); } catch (e) {}
    });
  }
  // the player is a Dynamic Island: a black pill at the top centre (artwork + a waveform in the
  // artwork's colour) that springs open into the full player on hover / tap, and peeks open
  // for a moment whenever the song changes
  var RADIO_ICONS = {
    play: '<svg class="ic-play" viewBox="0 0 28 28" aria-hidden="true"><path d="M8.5 5.6v16.8c0 1 1.1 1.6 1.9 1.1l13.4-8.4c.8-.5.8-1.7 0-2.2L10.4 4.5c-.8-.5-1.9.1-1.9 1.1z"/></svg>'
        + '<svg class="ic-pause" viewBox="0 0 28 28" aria-hidden="true"><rect x="7" y="5" width="5" height="18" rx="1.4"/><rect x="16" y="5" width="5" height="18" rx="1.4"/></svg>',
    prev: '<svg viewBox="0 0 34 24" aria-hidden="true"><path d="M16.5 5.2v13.6c0 1-1.1 1.5-1.9 1L4.3 13c-.7-.5-.7-1.5 0-2l10.3-6.8c.8-.5 1.9 0 1.9 1z"/><path d="M30.5 5.2v13.6c0 1-1.1 1.5-1.9 1L18.3 13c-.7-.5-.7-1.5 0-2l10.3-6.8c.8-.5 1.9 0 1.9 1z"/></svg>',
    next: '<svg viewBox="0 0 34 24" aria-hidden="true"><path d="M3.5 5.2v13.6c0 1 1.1 1.5 1.9 1L15.7 13c.7-.5.7-1.5 0-2L5.4 4.2c-.8-.5-1.9 0-1.9 1z"/><path d="M17.5 5.2v13.6c0 1 1.1 1.5 1.9 1L29.7 13c.7-.5.7-1.5 0-2L19.4 4.2c-.8-.5-1.9 0-1.9 1z"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M7.5 7.5l9 9M16.5 7.5l-9 9"/></svg>'
  };
  // Apple-style springs as CSS linear() curves: a lively one for opening (a touch of overshoot),
  // a calmer one for closing
  function bouncyEase(response, damping, dur) {
    if (!canLinear) return damping < 1 ? "cubic-bezier(0.34, 1.3, 0.5, 1)" : "cubic-bezier(0.25, 0.9, 0.3, 1)";
    var w0 = 2 * Math.PI / response, wd = w0 * Math.sqrt(1 - damping * damping), pts = [];
    for (var i = 0; i <= 48; i++) {
      var t = i / 48 * dur / 1000, v = 1 - Math.exp(-damping * w0 * t) * (Math.cos(wd * t) + (damping * w0 / wd) * Math.sin(wd * t));
      pts.push(+v.toFixed(4));
    }
    pts[pts.length - 1] = 1;
    return "linear(" + pts.join(", ") + ")";
  }
  var islandEasing = null;
  function islandSprings() {
    if (islandEasing) return;
    islandEasing = { open: bouncyEase(0.5, 0.74, 650), close: bouncyEase(0.42, 0.92, 500) };
    document.documentElement.style.setProperty("--ci-open", islandEasing.open);
    document.documentElement.style.setProperty("--ci-close", islandEasing.close);
  }
  var WAVE = '<span class="ci-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>';
  var SPIN = '<span class="ci-spin" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>';
  var ISLAND_SVG = {
    queue: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="4.5" cy="6.5" r="1.6"/><circle cx="4.5" cy="12" r="1.6"/><circle cx="4.5" cy="17.5" r="1.6"/><rect x="8.5" y="5.5" width="12.5" height="2" rx="1"/><rect x="8.5" y="11" width="12.5" height="2" rx="1"/><rect x="8.5" y="16.5" width="12.5" height="2" rx="1"/></svg>',
    volLow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 9.2h3.2l4.6-3.9c.7-.6 1.7-.1 1.7.8v11.8c0 .9-1 1.4-1.7.8l-4.6-3.9H3.5c-.6 0-1-.4-1-1V10.2c0-.6.4-1 1-1z"/><path class="ci-vol-mute" d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    volHigh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 9.2h3l4.3-3.7c.7-.6 1.7-.1 1.7.8v11.4c0 .9-1 1.4-1.7.8l-4.3-3.7h-3c-.6 0-1-.4-1-1V10.2c0-.6.4-1 1-1z"/><path d="M14.6 9.2a4 4 0 0 1 0 5.6M17.4 6.6a7.7 7.7 0 0 1 0 10.8M20.2 4a11.4 11.4 0 0 1 0 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'
  };
  var VOL_KEY = "btbr_radio_vol";
  function radioBuild() {
    islandSprings();
    var fr = siteLang() === "fr", el = document.createElement("div");
    el.className = "cur-island is-born"; el.setAttribute("role", "region"); el.setAttribute("aria-label", fr ? "Radio curation" : "Curation radio");
    el.innerHTML = '<button class="ci-compact" type="button" aria-expanded="false"><span class="ci-art"><img alt=""></span>' + WAVE + SPIN + "</button>"
      + '<div class="ci-expanded">'
      +   '<div class="ci-top"><button class="ci-art ci-art-lg ci-open" type="button" tabindex="-1"><img alt=""></button>'
      +     '<button class="ci-meta ci-open" type="button"><span class="ci-title"></span><span class="ci-sub"></span></button>' + WAVE + "</div>"
      +   '<div class="ci-progress"><span class="ci-time ci-now">0:00</span><span class="ci-track"><span class="ci-fill"></span></span><span class="ci-time ci-left">–:––</span>'
      +     '<span class="ci-status" aria-live="polite"></span></div>'
      +   '<div class="ci-ctl"><button class="ci-queue" type="button" aria-pressed="false">' + ISLAND_SVG.queue + "</button>"
      +     '<span class="ci-ctl-mid"><button class="ci-prev" type="button">' + RADIO_ICONS.prev + "</button>"
      +     '<button class="ci-play" type="button">' + RADIO_ICONS.play + SPIN + "</button>"
      +     '<button class="ci-next" type="button">' + RADIO_ICONS.next + "</button></span>"
      +     '<button class="ci-close" type="button">' + RADIO_ICONS.close + "</button></div>"
      +   '<div class="ci-vol"><button class="ci-mute" type="button">' + ISLAND_SVG.volLow + "</button>"
      +     '<span class="ci-vtrack" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100"><span class="ci-vfill"></span></span>'
      +     '<span class="ci-vol-hi" aria-hidden="true">' + ISLAND_SVG.volHigh + "</span></div>"
      +   '<div class="ci-q"><div class="ci-q-head"><b></b><span></span></div><div class="ci-q-list" role="list"></div></div>'
      + "</div>";
    document.body.appendChild(el);
    radio.el = el;
    radio.vol = (function () { var v = null; try { v = localStorage.getItem(VOL_KEY); } catch (e) {} return v == null ? 100 : Math.max(0, Math.min(100, +v || 0)); })();
    el.querySelector(".ci-prev").addEventListener("click", function () { radioLoad(radio.i - 1); });
    el.querySelector(".ci-next").addEventListener("click", function () { radioLoad(radio.i + 1); });
    el.querySelector(".ci-play").addEventListener("click", radioToggle);
    el.querySelector(".ci-close").addEventListener("click", radioClose);
    el.querySelector(".ci-queue").addEventListener("click", function () { queueSet(!radio.queue); });
    el.querySelector(".ci-q-list").addEventListener("click", function (e) { var b = e.target.closest(".ci-q-row"); if (b) radioLoad(+b.getAttribute("data-i"), true); });
    [].forEach.call(el.querySelectorAll(".ci-open"), function (b) { b.addEventListener("click", function () { islandSet(false); radioGoTo(radio.tracks[radio.i].slug); }); });
    el.querySelector(".ci-compact").addEventListener("click", function () { islandSet(!radio.open); });
    wireVolume(el);
    // pointer devices open it on hover; touch opens it with a tap and closes it with a tap elsewhere
    var hover = matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (hover) {
      el.addEventListener("pointerenter", function () { clearTimeout(radio.peekT); clearTimeout(radio.leaveT); radio.hovered = true; islandSet(true); });
      el.addEventListener("pointerleave", function () { radio.hovered = false; if (radio.dragging) return; radio.leaveT = setTimeout(function () { if (radio && !radio.hold && !el.contains(document.activeElement)) islandSet(false); }, 320); });
    }
    el.addEventListener("focusout", function (e) { if (radio && !el.contains(e.relatedTarget) && !radio.hovered && !radio.hold) islandSet(false); });
    document.addEventListener("pointerdown", radio.outside = function (e) { if (radio && radio.open && !el.contains(e.target)) { radio.hold = false; islandSet(false); } }, true);
    paintVol(); islandSize();
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.remove("is-born"); }); });
  }
  // the island's open height: the player, plus the queue when it's showing (up to five rows, then it scrolls)
  var CI_BASE = 197, CI_ROW = 48;
  function islandSize() {
    var r = radio; if (!r || !r.el) return;
    var h = CI_BASE + (r.queue ? 12 + 1 + 12 + 18 + 8 + Math.min(5, r.tracks.length) * CI_ROW + 8 : 0);
    r.el.style.setProperty("--ci-xh", h + "px");
  }
  function islandSet(open) {
    var r = radio; if (!r || !r.el || r.open === open) return;
    r.open = open;
    if (!open && r.queue) queueSet(false);
    r.el.classList.toggle("is-expanded", open);
    r.el.querySelector(".ci-compact").setAttribute("aria-expanded", String(open));
    r.el.querySelector(".ci-expanded").inert = !open;
  }
  // a new song: open for a moment, as iOS does, then settle back unless the reader is on it
  function islandPeek() {
    var r = radio; if (!r || !r.el || r.open) return;
    islandSet(true);
    clearTimeout(r.peekT);
    r.peekT = setTimeout(function () { if (radio && !radio.hovered && !radio.hold && !radio.el.contains(document.activeElement)) islandSet(false); }, 2600);
  }
  // ---- Up next: every song, the playing one marked; a tap plays it ----
  function queueSet(on) {
    var r = radio; if (!r || !r.el) return;
    r.queue = on;
    r.el.classList.toggle("is-queue", on);
    r.el.querySelector(".ci-queue").setAttribute("aria-pressed", String(on));
    if (on) queuePaint();
    islandSize();
    if (on) { var cur = r.el.querySelector(".ci-q-row.is-now"); if (cur) cur.scrollIntoView({ block: "nearest" }); }
  }
  function queuePaint() {
    var r = radio; if (!r || !r.el) return;
    var fr = siteLang() === "fr";
    r.el.querySelector(".ci-q-head b").textContent = fr ? "À suivre" : "Up next";
    r.el.querySelector(".ci-q-head span").textContent = r.tracks.length + (fr ? " chansons" : " songs");
    r.el.querySelector(".ci-q-list").innerHTML = r.tracks.map(function (tr, k) {
      var now = k === r.i;
      return '<button class="ci-q-row' + (now ? " is-now" : "") + '" type="button" role="listitem" data-i="' + k + '"' + (now ? ' aria-current="true"' : "") + ">"
        + '<span class="ci-q-art">' + (tr.art ? '<img src="' + esc(tr.art) + '" alt="" loading="lazy">' : "") + "</span>"
        + '<span class="ci-q-text"><span class="ci-q-title">' + htmlEsc(tr.title) + '</span><span class="ci-q-sub">' + htmlEsc([tr.artist, loc(tr.t, "title")].filter(Boolean).join(" — ")) + "</span></span>"
        + '<span class="ci-q-end">' + (now ? WAVE : htmlEsc(curNo(tr.t))) + "</span></button>";
    }).join("");
  }
  // ---- volume: YouTube's own 0–100, remembered on this device ----
  function radioVol(v, save) {
    var r = radio; if (!r) return;
    v = Math.max(0, Math.min(100, Math.round(v)));
    if (v > 0) r.volBefore = v;
    r.vol = v;
    radioCmd("setVolume", [v]); radioCmd(v ? "unMute" : "mute");
    paintVol();
    if (save) try { localStorage.setItem(VOL_KEY, String(v)); } catch (e) {}
  }
  function paintVol() {
    var r = radio; if (!r || !r.el) return;
    var fr = siteLang() === "fr", t = r.el.querySelector(".ci-vtrack");
    r.el.querySelector(".ci-vfill").style.width = r.vol + "%";
    t.setAttribute("aria-valuenow", r.vol); t.setAttribute("aria-label", "Volume"); t.setAttribute("aria-valuetext", r.vol + "%");
    r.el.classList.toggle("is-muted", r.vol === 0);
    r.el.querySelector(".ci-mute").setAttribute("aria-label", r.vol ? (fr ? "Couper le son" : "Mute") : (fr ? "Remettre le son" : "Unmute"));
  }
  function wireVolume(el) {
    var t = el.querySelector(".ci-vtrack");
    function at(e) { var b = t.getBoundingClientRect(); return (e.clientX - b.left) / b.width * 100; }
    t.addEventListener("pointerdown", function (e) {
      e.preventDefault(); t.setPointerCapture(e.pointerId); radio.dragging = true; el.classList.add("is-dragging"); radioVol(at(e));
    });
    t.addEventListener("pointermove", function (e) { if (radio && radio.dragging) radioVol(at(e)); });
    function end() { if (!radio || !radio.dragging) return; radio.dragging = false; el.classList.remove("is-dragging"); radioVol(radio.vol, true); }
    t.addEventListener("pointerup", end); t.addEventListener("pointercancel", end);
    t.addEventListener("keydown", function (e) {
      var v = radio.vol, k = e.key;
      if (k === "ArrowRight" || k === "ArrowUp") v += 5; else if (k === "ArrowLeft" || k === "ArrowDown") v -= 5;
      else if (k === "Home") v = 0; else if (k === "End") v = 100; else return;
      e.preventDefault(); radioVol(v, true);
    });
    el.querySelector(".ci-mute").addEventListener("click", function () { radioVol(radio.vol ? 0 : (radio.volBefore || 60), true); });
  }
  // the waveform takes the artwork's colour (kept light enough to read on black)
  function islandTint(src) {
    var r = radio; if (!r || !r.el || !src) return;
    var im = new Image(); im.crossOrigin = "anonymous";
    im.onload = function () {
      try {
        var c = document.createElement("canvas"); c.width = c.height = 12;
        var x = c.getContext("2d"); x.drawImage(im, 0, 0, 12, 12);
        var d = x.getImageData(0, 0, 12, 12).data, best = null, bs = -1;
        for (var i = 0; i < d.length; i += 4) {
          var R = d[i], G = d[i + 1], B = d[i + 2], mx = Math.max(R, G, B), mn = Math.min(R, G, B), s = mx ? (mx - mn) / mx : 0, score = s * (mx / 255);
          if (score > bs) { bs = score; best = [R, G, B]; }
        }
        var tint = "#fff";
        if (best && bs > 0.18) {
          var k = Math.max(1, 200 / Math.max(best[0], best[1], best[2]));      // lift dark colours so they read on black
          tint = "rgb(" + best.map(function (v) { return Math.min(255, Math.round(v * k)); }).join(",") + ")";
        }
        if (radio && radio.el) radio.el.style.setProperty("--ci-tint", tint);
      } catch (e) { if (radio && radio.el) radio.el.style.setProperty("--ci-tint", "#fff"); }
    };
    im.src = src;
  }
  function mmss(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
  function radioPaint() {
    var r = radio; if (!r || !r.el) return;
    var tr = r.tracks[r.i], el = r.el, fr = siteLang() === "fr";
    el.querySelector(".ci-title").textContent = tr.title;
    el.querySelector(".ci-sub").textContent = [tr.artist, loc(tr.t, "title")].filter(Boolean).join(" — ");
    el.querySelector(".ci-meta").setAttribute("aria-label", (fr ? "Ouvrir " : "Open ") + loc(tr.t, "title"));
    [].forEach.call(el.querySelectorAll(".ci-art img"), function (im) {
      if (im.getAttribute("src") === tr.art) return;
      im.classList.remove("is-in"); im.onload = function () { im.classList.add("is-in"); }; im.src = tr.art;
    });
    if (r.tinted !== tr.art) { r.tinted = tr.art; islandTint(tr.art); }
    el.classList.toggle("is-playing", !!r.playing);              // the button shows the intent
    el.classList.toggle("is-sounding", r.playing && !r.loading); // the waveform moves only with sound
    el.classList.toggle("is-loading", !!r.loading);
    // what's happening, said plainly: loading, waiting for a press (autoplay blocked), or couldn't start here
    el.classList.toggle("is-blocked", !!(r.blocked || r.failed));
    var st = el.querySelector(".ci-status");
    if (r.failed) st.innerHTML = (fr ? "Votre navigateur ne la lance pas ici — " : "Your browser won’t start it here — ")
      + '<a href="https://www.youtube.com/watch?v=' + tr.id + (tr.start ? "&t=" + tr.start : "") + '" target="_blank" rel="noopener">' + (fr ? "l’écouter sur YouTube" : "listen on YouTube") + " ↗</a>";
    else st.textContent = r.blocked ? (fr ? "Appuyez sur lecture pour commencer" : "Press play to start") : "";
    el.querySelector(".ci-queue").setAttribute("aria-label", fr ? "À suivre" : "Up next");
    if (r.queue) queuePaint();
    el.querySelector(".ci-play").setAttribute("aria-label", r.loading ? (fr ? "Chargement…" : "Loading…") : r.playing ? "Pause" : (fr ? "Lecture" : "Play"));
    el.querySelector(".ci-prev").setAttribute("aria-label", fr ? "Précédent" : "Previous");
    el.querySelector(".ci-next").setAttribute("aria-label", fr ? "Suivant" : "Next");
    el.querySelector(".ci-close").setAttribute("aria-label", fr ? "Fermer la radio" : "Close the radio");
    el.querySelector(".ci-compact").setAttribute("aria-label", (fr ? "Radio curation : " : "Curation radio: ") + tr.title + (tr.artist ? " — " + tr.artist : ""));
  }
  function radioTime(now, dur) {
    var r = radio; if (!r || !r.el) return;
    r.el.querySelector(".ci-fill").style.width = (dur ? Math.min(100, now / dur * 100) : 0) + "%";
    r.el.querySelector(".ci-now").textContent = mmss(now);
    r.el.querySelector(".ci-left").textContent = dur ? "−" + mmss(dur - now) : "–:––";
  }
  function radioCmd(func, args) { try { radio.frame.contentWindow.postMessage(JSON.stringify({ event: "command", func: func, args: args || [] }), "*"); } catch (e) {} }
  function radioQuietOthers() {
    songStop();
    if (window.__btbrAudio && !window.__btbrAudio.paused) window.__btbrAudio.pause();
  }
  // still loading after a while: the browser held autoplay back, so ask for a press
  function radioWatch(ms, then) {
    var r = radio; clearTimeout(r.loadT);
    r.loadT = setTimeout(function () { if (radio === r && r.loading) { r.loading = false; r.playing = false; then(r); radioPaint(); r.hold = true; islandSet(true); } }, ms);
  }
  function radioLoad(i, stayOpen) {
    var r = radio; if (!r || !r.tracks.length) return;
    r.i = (i + r.tracks.length) % r.tracks.length;
    var tr = r.tracks[r.i];
    radioQuietOthers();
    if (!r.frame) {
      var f = document.createElement("iframe");
      f.allow = "autoplay; encrypted-media"; f.className = "cur-song-player"; f.title = "Radio player"; f.setAttribute("aria-hidden", "true"); f.tabIndex = -1;
      f.src = "https://www.youtube-nocookie.com/embed/" + tr.id + "?enablejsapi=1&autoplay=1&playsinline=1&controls=0&start=" + tr.start + "&origin=" + encodeURIComponent(location.origin);
      f.addEventListener("load", function () { try { f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 2, channel: "widget" }), "*"); } catch (e) {} });
      document.body.appendChild(f); r.frame = f;
    } else {
      // the same player takes the next video, so it keeps the permission to play
      radioCmd("loadVideoById", [{ videoId: tr.id, startSeconds: tr.start }]);
    }
    r.playing = true; r.loading = true; r.dur = 0; r.blocked = false; r.failed = false; r.hold = false;
    radioTime(0, 0);
    radioPaint();
    radioWatch(7000, function (x) { x.blocked = true; });
    if (!stayOpen) setTimeout(islandPeek, r.started ? 0 : 420);
    r.started = true;
  }
  function radioToggle() {
    var r = radio; if (!r || !r.frame) return;
    if (r.playing && !r.loading) { radioCmd("pauseVideo"); r.playing = false; }
    else if (r.loading) return;
    else {
      radioQuietOthers(); radioCmd("playVideo"); r.playing = true;
      if (r.blocked || r.failed) { r.blocked = false; r.failed = false; r.loading = true; radioWatch(5000, function (x) { x.failed = true; }); }
    }
    radioPaint();
  }
  function radioPause() { if (radio && radio.playing && radio.frame) { radioCmd("pauseVideo"); radio.playing = false; radioPaint(); } }
  function radioClose() {
    var r = radio; if (!r) return; radio = null;
    if (r.frame) r.frame.remove();
    clearTimeout(r.peekT); clearTimeout(r.leaveT); clearTimeout(r.loadT);
    if (r.outside) document.removeEventListener("pointerdown", r.outside, true);
    if (r.el) { r.el.classList.remove("is-expanded"); r.el.classList.add("is-born"); setTimeout(function () { r.el.remove(); }, reduceMotion ? 0 : 420); }
  }
  // "from <topic>": open its room — here on the table, or by walking back to it (soft navigation, so the music goes on)
  function radioGoTo(slug) {
    if (document.querySelector(".curation-frame") && curList) {
      searchGo({ kind: "topic", t: curList.filter(function (x) { return x.slug === slug; })[0] || { slug: slug } });
      return;
    }
    var a = document.createElement("a"); a.href = "/curation/#" + encodeURIComponent(slug); a.hidden = true;
    document.body.appendChild(a); a.click(); a.remove();
  }
  window.addEventListener("message", function (e) {
    var r = radio; if (!r || !r.frame || e.source !== r.frame.contentWindow) return;
    var d; try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch (x) { return; }
    if (!d) return;
    if (d.event === "onError") { if (++r.fails < r.tracks.length) radioLoad(r.i + 1); else radioClose(); return; }
    var info = d.info; if (!info) return;
    if (!r.ready) { r.ready = true; radioVol(r.vol); }        // the player is listening: give it the remembered volume
    if (info.playerState === 1) {
      r.fails = 0; clearTimeout(r.loadT);
      if (r.loading || !r.playing || r.blocked || r.failed) { r.loading = false; r.playing = true; r.blocked = false; r.failed = false; r.hold = false; radioPaint(); }
    }
    if (info.playerState === 3 && r.playing && !r.loading) { r.loading = true; radioPaint(); }   // buffering
    if (info.playerState === 5 && r.loading) { clearTimeout(r.loadT); r.loading = false; r.playing = false; r.blocked = true; radioPaint(); r.hold = true; islandSet(true); }
    if (info.playerState === 2 && r.playing && !r.loading) { r.playing = false; radioPaint(); }
    if (info.playerState === 0) { radioLoad(r.i + 1); return; }
    if (info.duration) r.dur = info.duration;
    if (info.currentTime != null && r.dur) radioTime(info.currentTime, r.dur);
  });

  // ---- site language (EN / FR) ----
  // English by default; the choice is remembered per device. Static page text
  // is translated by /i18n/fr.js — a map from the English (an element's inner
  // HTML, whitespace collapsed) to its French — fetched only once someone picks
  // FR. Each swapped element keeps its English in a data-en-* attribute, so
  // flipping back is exact.
  var LANG_KEY = "btbr_lang";
  function siteLang() {
    var v = null;
    try { v = localStorage.getItem(LANG_KEY) || localStorage.getItem("btbr_cur_lang"); } catch (e) {}
    return v === "fr" ? "fr" : "en";
  }
  function tr(en) { return (siteLang() === "fr" && window.__btbrFR && window.__btbrFR[en]) || en; }
  var frLoading = null;
  function loadFR() {
    if (window.__btbrFR) return Promise.resolve();
    if (!frLoading) frLoading = new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = "/i18n/fr.js?v=7";
      s.onload = res;
      s.onerror = function () { frLoading = null; rej(); };
      document.head.appendChild(s);
    });
    return frLoading;
  }
  var I18N_SKIP = ".curation, .cur-modal, .cur-sub, .lang-btn, svg";
  var I18N_ATTRS = ["alt", "aria-label", "title"];
  function squash(s) { return s.replace(/\s+/g, " ").trim(); }
  function ownText(el) {
    for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) return true;
    return false;
  }
  // dict = the French map to translate into, or null to restore the English
  function i18nFrame(frame, dict, touched) {
    var all = frame.querySelectorAll("*");
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      // skip nodes already swapped out with their parent, and areas that
      // translate themselves (curation feed + pop-up)
      if (!frame.contains(el) || el.closest(I18N_SKIP)) continue;
      I18N_ATTRS.forEach(function (a) {
        var keep = "data-en-" + a;
        if (dict) {
          var v = !el.hasAttribute(keep) && el.getAttribute(a);
          var fr = v && dict[squash(v)];
          if (fr) { el.setAttribute(keep, v); el.setAttribute(a, fr); }
        } else if (el.hasAttribute(keep)) {
          el.setAttribute(a, el.getAttribute(keep)); el.removeAttribute(keep);
        }
      });
      if (dict) {
        if (el.hasAttribute("data-en-html") || !ownText(el)) continue;
        var html = dict[squash(el.innerHTML)];
        if (html == null) continue;
        el.setAttribute("data-en-html", el.innerHTML);
        el.innerHTML = html;
        touched.push(el);
      } else if (el.hasAttribute("data-en-html")) {
        el.innerHTML = el.getAttribute("data-en-html");
        el.removeAttribute("data-en-html");
        touched.push(el);
      }
    }
  }
  function i18nTitle(dict) {
    var root = document.documentElement, en = root.getAttribute("data-en-title");
    if (dict) {
      var fr = dict[document.title];
      if (fr) { root.setAttribute("data-en-title", document.title); document.title = fr; }
    } else if (en) {
      if (window.__btbrFR && document.title === window.__btbrFR[en]) document.title = en;
      root.removeAttribute("data-en-title");
    }
  }
  // put the page in the reader's language; `fade` re-develops the swapped
  // words (blur → sharp) when they flip it by hand
  function applyLang(fade) {
    var lang = siteLang(), root = document.documentElement;
    root.lang = lang;
    var label = lang === "fr" ? "Read in English" : "Lire en français";
    document.querySelectorAll(".lang-btn").forEach(function (b) {
      b.textContent = lang.toUpperCase();
      b.setAttribute("aria-label", label); b.title = label;
    });
    if (lang === "fr" && !window.__btbrFR) {
      // first paint of a French page waits (briefly) for the translations
      if (!fade) {
        root.classList.add("i18n-wait");
        setTimeout(function () { root.classList.remove("i18n-wait"); }, 1500);
      }
      loadFR().then(function () { root.classList.remove("i18n-wait"); applyLang(fade); },
                    function () { root.classList.remove("i18n-wait"); });
      return;
    }
    var dict = lang === "fr" ? window.__btbrFR : null, touched = [];
    var frame = document.querySelector(".frame");
    if (frame) i18nFrame(frame, dict, touched);
    i18nTitle(dict);
    reflect();
    applyCurLang(touched);
    if (fade && !reduceMotion) touched.forEach(function (el) {
      // leave hidden words hidden (e.g. the home page's hover-only "soon")
      if (!el || getComputedStyle(el).opacity === "0") return;
      el.classList.remove("lang-in"); void el.offsetWidth; el.classList.add("lang-in");
    });
  }
  function toggleLang() {
    try { localStorage.setItem(LANG_KEY, siteLang() === "fr" ? "en" : "fr"); } catch (e) { return; }
    applyLang(true);
  }
  // reveal the "Studio" link only on devices that have a saved publish token
  function initStudioLink() {
    var has = false;
    try { has = !!localStorage.getItem("btbr_cur_token"); } catch (e) {}
    if (!has) return;
    document.querySelectorAll(".studio-reveal[hidden]").forEach(function (el) { el.hidden = false; });
  }
  window.__btbrInitStudioLink = initStudioLink;
  function initHomeSoon() {
    var link = document.getElementById("curationLink");
    if (!link || link.dataset.checked) return;
    link.dataset.checked = "1";
    fetch("/curation/topics/index.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : []; }).then(function (list) {
      if (!list || !list.length) link.classList.add("is-soon");
    }).catch(function () { link.classList.add("is-soon"); });
  }
  window.__btbrInitCuration = initCuration;
  window.__btbrInitHomeSoon = initHomeSoon;
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest(".lang-btn")) { toggleLang(); return; }
    // the label's title button and the cover tray both open the topic
    var openBtn = t.closest(".cur-open, .cur-card .cur-tray");
    if (openBtn) { var card = openBtn.closest(".cur-card"); if (card) openCurTopic(card.dataset.slug); return; }
    var rss = t.closest(".cur-next-rss");
    if (rss) { e.preventDefault(); copyFeed(rss); return; }
    if (t.closest(".cur-search-btn")) { openSearch(); return; }
    var pick = t.closest(".cur-pick");
    if (pick) { if (curMenu) closeThemeMenu(true); else openThemeMenu(pick); return; }
    var sp = t.closest(".cur-song-play");
    if (sp) { var tune = sp.closest(".cur-tune"); if (tune) songToggle(tune); return; }
    var sh = t.closest(".cur-modal-share");
    if (sh) { shareTopic(sh); return; }
    var zt = t.closest(".cur-zoomable, .cur-hot");
    if (zt && zt.closest(".cur-modal-content")) {
      if (zt.classList.contains("cur-print") && !reduceMotion && !focusState && !zt.classList.contains("is-peeled")) {
        zt.classList.add("is-peeled");
        setTimeout(function () { openFocus(zt); }, 260);
        return;
      }
      openFocus(zt); return;
    }
    if (t.closest(".cur-modal-close") || t.classList.contains("cur-modal-backdrop")) closeCurModal();
  });
  document.addEventListener("pointerover", function (e) {
    var h = e.target && e.target.closest && e.target.closest(".cur-hot");
    if (h && !h.__pre) { h.__pre = new Image(); h.__pre.src = h.getAttribute("data-src"); }
  });
  document.addEventListener("keydown", function (e) {
    if (document.querySelector(".curation-frame") && !e.altKey && (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")
        || (e.key === "/" && !e.metaKey && !e.ctrlKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !e.target.isContentEditable))) {
      e.preventDefault(); openSearch(); return;
    }
    if (e.target && e.target.classList && e.target.classList.contains("cur-pick") && e.key === "ArrowDown") { e.preventDefault(); openThemeMenu(e.target); return; }
    if (e.key === "Escape") { if (curMenu) { closeThemeMenu(true); return; } if (!closeFocus()) closeCurModal(); return; }
    if (focusState && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); stepFocus(e.key === "ArrowRight" ? 1 : -1); return; }
    var z = e.target && e.target.classList && e.target.classList.contains("cur-zoomable");
    if (z && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openFocus(e.target); }
  });

  bindPage();
})();
