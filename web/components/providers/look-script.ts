export const LOOK_KEY = "fruvanta:look";

/** Runs in <head> before paint so the saved colour theme / dark mode / text size never flashes. */
export const lookScript = `try{var l=JSON.parse(localStorage.getItem("${LOOK_KEY}")||"{}");var h=document.documentElement;if(l.brand)h.dataset.brand=l.brand;if(l.theme)h.dataset.theme=l.theme;if(l.text_size)h.dataset.text=l.text_size;}catch(e){}`;
