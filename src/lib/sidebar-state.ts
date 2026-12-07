export const SIDEBAR_KEY = "sidebar-collapsed";

const ATTRIBUTE = "data-sidebar-collapsed";

// Closed by default: only a saved "0" (the person opened it) keeps it open; no saved choice, or blocked storage, means closed.
export const sidebarScript = `(function(){var c=true;try{c=localStorage.getItem("${SIDEBAR_KEY}")!=="0"}catch(e){}if(c)document.documentElement.setAttribute("${ATTRIBUTE}","")})()`;

const listeners = new Set<() => void>();

function readStored(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) !== "0";
  } catch {
    return true;
  }
}

function apply(collapsed: boolean) {
  document.documentElement.toggleAttribute(ATTRIBUTE, collapsed);
  for (const listener of listeners) listener();
}

export const isSidebarCollapsed = () => document.documentElement.hasAttribute(ATTRIBUTE);

export function setSidebarCollapsed(collapsed: boolean) {
  try {
    localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0");
  } catch {
    // Blocked storage: the choice lasts until the page closes.
  }
  apply(collapsed);
}

export const restoreSidebarCollapsed = () => apply(readStored());

export function subscribeSidebarCollapsed(listener: () => void) {
  listeners.add(listener);
  // Another tab changed the choice
  const onStorage = (event: StorageEvent) => {
    if (event.key === SIDEBAR_KEY || event.key === null) apply(readStored());
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
