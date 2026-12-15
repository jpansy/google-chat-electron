const appUrl = 'https://mail.google.com/chat/u/0';

export default Object.freeze({
  appUrl,
  logoutUrl: 'https://www.google.com/accounts/Logout?continue=' + appUrl,
  // Without a "service" parameter, Google shows the sign-in page and not its marketing site
  signInUrl: 'https://accounts.google.com/ServiceLogin?continue=' + encodeURIComponent(appUrl)
})
