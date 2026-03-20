import { createContext, useContext, useState, ReactNode } from "react";

const PASSWORD = "gingko2025";
const STORAGE_KEY = "gingko-unlocked";

interface LockCtx {
  unlocked: boolean;
  unlock: (pw: string) => boolean;
  lock: () => void;
}

const Ctx = createContext<LockCtx>({ unlocked: false, unlock: () => false, lock: () => {} });

export function LockProvider({ children }: { children: ReactNode }) {
  const [unlocked, setUnlocked] = useState(() => {
    try { return sessionStorage.getItem(STORAGE_KEY) === "1"; } catch { return false; }
  });

  const unlock = (pw: string) => {
    if (pw === PASSWORD) {
      setUnlocked(true);
      try { sessionStorage.setItem(STORAGE_KEY, "1"); } catch {}
      return true;
    }
    return false;
  };

  const lock = () => {
    setUnlocked(false);
    try { sessionStorage.removeItem(STORAGE_KEY); } catch {}
  };

  return <Ctx.Provider value={{ unlocked, unlock, lock }}>{children}</Ctx.Provider>;
}

export const useLock = () => useContext(Ctx);
