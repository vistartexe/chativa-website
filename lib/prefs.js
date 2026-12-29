// Display preferences kept in the browser. They sit on <html> so CSS can use them.
export const keys = { theme: 'chativa_theme', lang: 'chativa_ui_lang', rail: 'chativa_sidebar', notify: 'chativa_notifications' };

// Reminder notifications need the browser's permission and the user's own on/off switch.
export function notifyOn() {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  try { return localStorage.getItem(keys.notify) !== 'off'; } catch { return true; }
}
export function setNotify(on) {
  try { localStorage.setItem(keys.notify, on ? 'on' : 'off'); } catch {}
}

// Runs in <head> before the first paint, so there is no flash of the wrong theme or sidebar.
// Indonesian pages stay hidden until React swaps the English server text (2 second safety limit).
export const bootScript = `(function(){var d=document.documentElement;try{
if(localStorage.getItem('${keys.theme}')==='dark')d.dataset.theme='dark';
if(localStorage.getItem('${keys.rail}')==='collapsed')d.dataset.rail='collapsed';
if(localStorage.getItem('${keys.lang}')==='id'){d.lang='id';d.dataset.langPending='';setTimeout(function(){delete d.dataset.langPending},2000)}
}catch(e){}})()`;
