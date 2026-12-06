// Deployed only on public website pages. No CLI, app, or Studio imports.
(() => {
  "use strict";
  const { projectKey, product, origin, paths } = /* @config */ null;
  const publicRoute = (url) => !url.hash.startsWith("#/") || url.hash === "#/";
  if (location.origin !== origin || !paths.includes(location.pathname) || !publicRoute(location) ||
      navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;

  const script = document.currentScript;
  const consentKey = `agentix.analytics.${product}.v1`;
  const permitted = new Set(paths);
  const preference = () => {
    try { return localStorage.getItem(consentKey); }
    catch { return null; }
  };
  const panel = document.createElement("aside");
  panel.setAttribute("aria-label", "Analytics preferences");
  panel.style.cssText = "box-sizing:border-box;display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;padding:.65rem 1rem;position:relative;z-index:5;color:#222;background:#fff;border:1px solid #bbb;font:14px/1.4 system-ui,sans-serif";
  const note = document.createElement("span");
  const choice = (label, action) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.style.cssText = "cursor:pointer;padding:.35rem .6rem;border:1px solid #777;border-radius:.25rem;background:white;color:#222;font:inherit";
    button.addEventListener("click", action);
    return button;
  };
  const allow = choice("Allow analytics", () => setPreference("allow"));
  const decline = choice("Decline analytics", () => setPreference("decline"));
  const settings = choice("Analytics preferences", () => {
    note.hidden = allow.hidden = decline.hidden = false;
    settings.hidden = true;
    allow.focus();
  });
  note.textContent = "Optional: share anonymous page visits with PostHog (US). No session recording or form data.";
  panel.append(note, allow, decline, settings);
  document.body.append(panel);

  let initialized = false, loading = false;
  const showPreference = () => {
    note.hidden = allow.hidden = decline.hidden = preference() !== null;
    settings.hidden = !note.hidden;
  };
  function setPreference(value) {
    try { localStorage.setItem(consentKey, value); }
    catch { return; } // Fail closed if there is no place to record consent.
    syncPreference();
    settings.focus();
  }
  function beforeSend(event) {
    if (!event || preference() !== "allow" ||
        (event.event !== "$pageview" && event.event !== "$pageleave")) return null;
    let url;
    try { url = new URL(event.properties?.$current_url || location.href); }
    catch { return null; }
    if (url.origin !== origin || !permitted.has(url.pathname) || !publicRoute(url)) return null;
    const safe = {
      agentix_project_id: product,
      token: projectKey,
      environment: "production",
      $current_url: origin + url.pathname,
      $pathname: url.pathname,
      $host: url.host,
      $geoip_disable: true,
      $process_person_profile: false,
    };
    for (const name of ["distinct_id", "$session_id", "$window_id", "$pageview_id", "$prev_pageview_pathname"]) {
      const value = event.properties?.[name];
      if (typeof value !== "string") continue;
      if (name === "$prev_pageview_pathname" && !permitted.has(value)) continue;
      safe[name] = value;
    }
    for (const name of ["$prev_pageview_duration", "$prev_pageview_max_scroll_percentage"]) {
      const value = event.properties?.[name];
      if (typeof value === "number" && Number.isFinite(value)) safe[name] = value;
    }
    return { ...event, properties: safe };
  }
  function start() {
    if (initialized) {
      if (window.posthog.has_opted_out_capturing()) {
        window.posthog.opt_in_capturing({ captureEventName: false });
        window.posthog.capture("$pageview");
      }
      return;
    }
    if (loading) return;
    loading = true;
    const sdk = document.createElement("script");
    sdk.src = new URL("./posthog.js", script.src).href;
    sdk.referrerPolicy = "no-referrer";
    sdk.onerror = () => { loading = false; sdk.remove(); };
    sdk.onload = () => {
      loading = false;
      if (preference() !== "allow" || !permitted.has(location.pathname) ||
          initialized || !window.posthog?.init) return;
      window.posthog.init(projectKey, {
        api_host: "https://us.i.posthog.com",
        defaults: "2026-08-30",
        persistence: "sessionStorage",
        person_profiles: "never",
        capture_pageview: "history_change",
        capture_pageleave: true,
        autocapture: false,
        disable_session_recording: true,
        disable_surveys: true,
        disable_conversations: true,
        disable_product_tours: true,
        advanced_disable_flags: true,
        disable_web_experiments: true,
        disable_external_dependency_loading: true,
        disable_capture_request_response: true,
        disable_compression: true,
        cross_subdomain_cookie: false,
        save_referrer: false,
        save_campaign_params: false,
        capture_performance: false,
        request_batching: false,
        respect_dnt: true,
        before_send: beforeSend,
      });
      initialized = true;
    };
    document.head.append(sdk);
  }
  function syncPreference() {
    showPreference();
    if (preference() === "allow" && permitted.has(location.pathname)) start();
    else if (initialized) window.posthog.opt_out_capturing({ clear_persistence: true });
  }

  syncPreference();
  window.addEventListener("storage", (event) => {
    if (event.key === consentKey || event.key === null) syncPreference();
  });
})();
