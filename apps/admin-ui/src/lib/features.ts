declare const window: Window & {
  __CONFIG__?: { REPORTING_ENABLED?: string };
};

/** Off hides the Reporting page, for installs that do not run Superset. On unless set to "false". */
export function reportingEnabled(): boolean {
  return window.__CONFIG__?.REPORTING_ENABLED !== "false";
}
