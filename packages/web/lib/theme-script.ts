export const themeKey = 'premortem-theme';

/** Runs in <head>, before the first paint, so a saved dark theme does not flash white. */
export const themeScript = `try{var t=new URLSearchParams(location.search).get('theme')||localStorage.getItem('${themeKey}');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t}catch(e){}`;
