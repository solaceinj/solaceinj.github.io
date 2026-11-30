(() => {
  "use strict";

  document.documentElement.classList.add("js");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const nav = document.querySelector(".primary-nav");
  const menu = document.querySelector(".menu-toggle");
  const header = document.querySelector(".site-header");
  const progress = document.getElementById("scroll-progress");

  function setMenu(open, focus = false) {
    nav.classList.toggle("is-open", open);
    menu.setAttribute("aria-expanded", String(open));
    menu.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
    if (focus) menu.focus({ preventScroll: true });
  }

  menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") !== "true"));
  nav.addEventListener("click", (event) => { if (event.target.closest("a")) setMenu(false); });
  document.addEventListener("click", (event) => { if (!event.target.closest(".nav-shell")) setMenu(false); });
  document.addEventListener("focusin", (event) => { if (!event.target.closest(".nav-shell")) setMenu(false); });
  window.matchMedia("(max-width: 940px)").addEventListener("change", () => setMenu(false));

  document.querySelectorAll('a[href="#top"]').forEach((link) => link.addEventListener("click", (event) => {
    event.preventDefault();
    setMenu(false);
    document.querySelector(".site-header .brand").focus({ preventScroll: true });
    window.scrollTo({ top: 0, left: 0, behavior: reduceMotion.matches ? "instant" : "smooth" });
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  }));

  const reveals = [...document.querySelectorAll(".reveal")];
  let revealObserver;
  if ("IntersectionObserver" in window && !reduceMotion.matches) {
    revealObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.dataset.revealState = "visible";
        revealObserver.unobserve(entry.target);
      }
    }, { threshold: 0.06, rootMargin: "0px 0px -24px 0px" });
    reveals.forEach((el) => { el.dataset.revealState = "pending"; revealObserver.observe(el); });
  }

  const sections = [...document.querySelectorAll("main section[id]")];
  const links = [...nav.querySelectorAll("a")];
  const art = document.querySelector(".workspace-art");
  const frontCard = document.querySelector(".workspace-card-front");
  const backCard = document.querySelector(".workspace-card-back");
  const communityArt = document.querySelector(".community-art");
  const communityCenter = document.querySelector(".community-center");
  let pending = false;

  function updateScroll() {
    const max = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0})`;
    header.classList.toggle("is-scrolled", scrollY > 12);
    let active = "";
    for (const section of sections) if (section.getBoundingClientRect().top < innerHeight * 0.45) active = section.id;
    for (const link of links) {
      if (scrollY > 100 && link.hash === `#${active}`) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
    if (!reduceMotion.matches) {
      const phase = Math.max(0, Math.min(1, (innerHeight - art.getBoundingClientRect().top) / (innerHeight + art.offsetHeight)));
      frontCard.style.transform = `translateY(${18 - phase * 30}px) rotate(${-9 + phase * 10}deg)`;
      backCard.style.transform = `translateY(${phase * 12}px) rotate(${12 - phase * 10}deg)`;
      const turn = Math.max(0, Math.min(1, (innerHeight - communityArt.getBoundingClientRect().top) / (innerHeight + communityArt.offsetHeight)));
      communityCenter.style.transform = `rotate(${-20 + turn * 28}deg)`;
    }
    pending = false;
  }

  function requestScroll() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(updateScroll);
  }

  addEventListener("scroll", requestScroll, { passive: true });
  addEventListener("resize", requestScroll);
  addEventListener("load", requestScroll);
  if ("ResizeObserver" in window) new ResizeObserver(requestScroll).observe(document.body);
  reduceMotion.addEventListener("change", () => {
    if (reduceMotion.matches) {
      revealObserver?.disconnect();
      reveals.forEach((el) => { el.dataset.revealState = "visible"; });
      [frontCard, backCard, communityCenter].forEach((el) => { el.style.transform = ""; });
    }
    requestScroll();
  });
  updateScroll();

  const preview = document.getElementById("app-preview");
  const frame = document.getElementById("solace-preview");
  const expand = document.getElementById("expand-preview");
  const feedback = document.getElementById("preview-feedback");

  function setExpanded(open) {
    preview.classList.toggle("is-expanded", open);
    document.body.classList.toggle("preview-expanded", open);
    expand.setAttribute("aria-pressed", String(open));
    expand.setAttribute("aria-label", open ? "Collapse preview" : "Expand preview");
    expand.querySelector("span").textContent = open ? "Collapse" : "Expand";
    if (!open) expand.focus({ preventScroll: true });
  }

  function openPreview() {
    preview.classList.remove("is-closed", "is-minimized");
    preview.querySelector(".preview-reopen").hidden = true;
    feedback.textContent = "";
    requestScroll();
  }

  expand.addEventListener("click", () => { openPreview(); setExpanded(!preview.classList.contains("is-expanded")); });
  document.getElementById("reopen-preview").addEventListener("click", openPreview);
  document.getElementById("reset-preview").addEventListener("click", () => {
    openPreview();
    frame.contentWindow.postMessage({ type: "solace-preview-reset" }, location.origin);
    feedback.textContent = "Preview reset. Saved presets are kept.";
  });
  addEventListener("message", (event) => {
    if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
    const type = event.data?.type;
    if (type === "solace-preview-close" || type === "solace-preview-minimize") {
      setExpanded(false);
      preview.classList.add(type === "solace-preview-close" ? "is-closed" : "is-minimized");
      preview.querySelector(".preview-reopen").hidden = false;
      preview.querySelector("#reopen-preview").focus({ preventScroll: true });
    }
    if (type === "solace-preview-discord") window.open("https://discord.gg/qPFhhKGAAq", "_blank", "noopener,noreferrer");
    if (type === "solace-preview-release") window.open("https://github.com/solaceinj/solaceinj/releases/latest", "_blank", "noopener,noreferrer");
    if (type === "solace-preview-escape") setExpanded(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (menu.getAttribute("aria-expanded") === "true") setMenu(false, true);
    if (preview.classList.contains("is-expanded")) setExpanded(false);
  });

  const lock = document.querySelector(".toggle-visual");
  lock.addEventListener("click", () => {
    const enabled = lock.getAttribute("aria-checked") !== "true";
    lock.setAttribute("aria-checked", String(enabled));
    document.getElementById("lock-label").textContent = `Flag lock ${enabled ? "enabled" : "disabled"}`;
    frame.contentWindow.postMessage({ type: "solace-preview-lock", enabled }, location.origin);
  });

  const copyButton = document.getElementById("copy-invite");
  copyButton.addEventListener("click", async () => {
    copyButton.disabled = true;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(copyButton.dataset.copyUrl);
      document.getElementById("copy-feedback").textContent = "Invite copied. See you there.";
    } catch {
      document.getElementById("copy-feedback").textContent = `Copy this invite: ${copyButton.dataset.copyUrl}`;
    } finally { copyButton.disabled = false; }
  });

  const repo = "https://github.com/solaceinj/solaceinj";
  const releases = `${repo}/releases`;
  const releaseCard = document.querySelector(".release-card");
  const retry = document.getElementById("retry-release");
  const releaseLinks = [...document.querySelectorAll("[data-release-link]")];
  const releaseLabel = document.getElementById("release-label");
  const releaseVersion = document.getElementById("release-version");
  const cardVersion = document.getElementById("release-card-version");
  const cardTitle = document.getElementById("release-card-title");
  const cardDescription = document.getElementById("release-card-description");
  const sourceStatus = document.getElementById("release-source-status");
  let releaseBusy = false;

  function officialUrl(value, prefix) {
    if (typeof value !== "string" || value.length > 2048) return null;
    try {
      const url = new URL(value);
      return url.origin === "https://github.com" && !url.username && !url.password && url.pathname.startsWith(prefix) ? url.href : null;
    } catch { return null; }
  }

  function releaseUnavailable(status) {
    releaseCard.dataset.state = "unavailable";
    document.getElementById("release-indicator").dataset.state = "unavailable";
    releaseLabel.textContent = "Release details unavailable";
    releaseVersion.textContent = "See GitHub";
    cardVersion.textContent = "GitHub Releases";
    cardTitle.textContent = "Find your next release on GitHub.";
    cardDescription.textContent = status === 404
      ? "No public release could be found. Check the official repository for availability and updates."
      : status === 403 || status === 429
        ? "GitHub is limiting release lookups. You can still check the official releases page."
        : "Release details could not be loaded. Open GitHub to check the latest available version.";
    document.getElementById("release-published").textContent = "See GitHub";
    document.getElementById("release-size").textContent = "GitHub Releases";
    document.getElementById("final-release-line").textContent = "Windows desktop app · Check releases on GitHub";
    sourceStatus.textContent = "Version not verified";
    document.getElementById("release-notes").href = releases;
    document.getElementById("release-notes").firstChild.textContent = "Release history ";
    for (const link of releaseLinks) {
      link.href = releases;
      link.querySelector(".button-copy")?.replaceChildren(link.classList.contains("button-nav") ? "Get Solace" : "View GitHub Releases");
    }
    retry.hidden = false;
  }

  async function loadRelease() {
    if (releaseBusy) return;
    releaseBusy = true;
    retry.disabled = true;
    releaseCard.setAttribute("aria-busy", "true");
    releaseCard.dataset.state = "checking";
    document.getElementById("release-indicator").dataset.state = "checking";
    releaseLabel.textContent = "Checking GitHub for the latest release";
    releaseVersion.textContent = "Loading";
    cardVersion.textContent = "Checking GitHub";
    cardDescription.textContent = "Looking up the newest published release and its downloads.";
    sourceStatus.textContent = "Checking official repository";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const resp = await fetch("https://api.github.com/repos/solaceinj/solaceinj/releases/latest", {
        headers: { Accept: "application/vnd.github+json" }, signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer"
      });
      if (!resp.ok) return releaseUnavailable(resp.status);
      const release = await resp.json();
      const url = officialUrl(release?.html_url, "/solaceinj/solaceinj/releases/tag/");
      if (!url || release.draft !== false || typeof release.tag_name !== "string" || !release.tag_name.trim() || release.tag_name.length > 100) return releaseUnavailable(0);
      const assets = Array.isArray(release.assets) ? release.assets.slice(0, 100) : [];
      const asset = assets.find((item) => item && typeof item.name === "string" && ["solace.zip", "solace.exe.zip"].includes(item.name.toLowerCase()) && officialUrl(item.browser_download_url, "/solaceinj/solaceinj/releases/download/"));
      const version = release.tag_name.trim();
      const published = typeof release.published_at === "string" ? new Date(release.published_at) : null;
      releaseCard.dataset.state = "verified";
      document.getElementById("release-indicator").dataset.state = "verified";
      releaseLabel.textContent = "Latest release on GitHub";
      releaseVersion.textContent = version;
      cardVersion.textContent = version;
      cardTitle.textContent = typeof release.name === "string" && release.name.trim() ? release.name.trim().slice(0, 160).replaceAll("—", "-") : `Solace ${version}`;
      cardDescription.textContent = asset ? "The latest Solace package, directly from the official GitHub release." : "Visit GitHub for downloads and release notes.";
      document.getElementById("release-published").textContent = published && Number.isFinite(published.getTime()) ? new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(published) : "See release notes";
      document.getElementById("release-size").textContent = asset && Number.isSafeInteger(asset.size) && asset.size >= 0 ? `${(asset.size / 1024 / 1024).toFixed(1)} MB · ZIP` : "GitHub Releases";
      document.getElementById("final-release-line").textContent = `${version} · Windows desktop app · Verified on GitHub`;
      sourceStatus.textContent = "Verified from GitHub";
      document.getElementById("release-notes").href = url;
      document.getElementById("release-notes").firstChild.textContent = "Release notes ";
      for (const link of releaseLinks) {
        link.href = asset ? officialUrl(asset.browser_download_url, "/solaceinj/solaceinj/releases/download/") : url;
        const label = link.querySelector(".button-copy");
        if (label) label.textContent = link.classList.contains("button-nav") ? "Get Solace" : asset ? "Download Solace" : "View latest release";
      }
      retry.hidden = true;
    } catch { releaseUnavailable(0); }
    finally {
      clearTimeout(timeout);
      releaseBusy = false;
      retry.disabled = false;
      releaseCard.removeAttribute("aria-busy");
    }
  }

  retry.addEventListener("click", loadRelease);
  window.lucide?.createIcons();
  loadRelease();
})();
