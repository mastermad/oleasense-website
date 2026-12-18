/* En local et sur nginx, l'API reste en même origine. GitHub Pages appelle l'API applicative publique. */
var publicSite = /^(www\.)?oleasense\.com$/i.test(window.location.hostname);
window.OLEASENSE_CONFIG = {
  apiBaseUrl: publicSite ? 'https://app.oleasense.com' : ''
};
