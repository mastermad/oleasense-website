const CLOUDFLARE_WEB_ANALYTICS_TOKEN = '3658fe6ae1c54cb78a4174ba87d28146';
const PRODUCTION_HOSTNAMES = new Set(['oleasense.com', 'www.oleasense.com']);

export function shouldLoadCloudflareWebAnalytics(hostname, protocol) {
  return protocol === 'https:' && PRODUCTION_HOSTNAMES.has(hostname.toLowerCase());
}

export function hasAnalyticsConsent(consent) {
  return consent?.analytics === true;
}

export function loadCloudflareWebAnalytics(document, location, consent) {
  if (!hasAnalyticsConsent(consent)) return null;
  if (!shouldLoadCloudflareWebAnalytics(location.hostname, location.protocol)) return null;
  if (document.getElementById('cloudflare-web-analytics')) return null;

  // Cloudflare Web Analytics
  const script = document.createElement('script');
  script.id = 'cloudflare-web-analytics';
  script.defer = true;
  script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  script.setAttribute('data-cf-beacon', JSON.stringify({ token: CLOUDFLARE_WEB_ANALYTICS_TOKEN }));
  document.head.appendChild(script);
  // End Cloudflare Web Analytics
  return script;
}

export function initCloudflareWebAnalytics(window) {
  const load = consent => loadCloudflareWebAnalytics(window.document, window.location, consent);
  load(window.OLEASENSE_CONSENT);
  window.addEventListener('oleasense:consent-change', event => load(event.detail?.choices));
}

if (typeof window !== 'undefined') {
  initCloudflareWebAnalytics(window);
}
