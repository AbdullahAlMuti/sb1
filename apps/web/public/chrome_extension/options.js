// Points the button at this build's dashboard (development builds use another address).
// This is a separate file because Chrome blocks inline scripts on extension pages.
const dashboardUrl = typeof ExtensionConfig !== 'undefined' && ExtensionConfig.URLS?.WEB_APP_DASHBOARD;
if (dashboardUrl) document.getElementById('dashBtn').href = dashboardUrl;
