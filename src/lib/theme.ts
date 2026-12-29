export const THEME_STORAGE_KEY = "kb-theme";

/**
 * Exécuté dans <head>, avant le premier affichage : sans lui, un visiteur en mode clair
 * voit d'abord la page sombre envoyée par le serveur. L'administration reste sombre.
 */
export const THEME_INIT_SCRIPT = `(function(){try{if(/^\\/admin(\\/|$)/.test(location.pathname))return;if(localStorage.getItem("${THEME_STORAGE_KEY}")!=="light")return;var r=document.documentElement;r.setAttribute("data-theme","light");r.classList.remove("dark");r.classList.add("light")}catch(e){}})()`;
