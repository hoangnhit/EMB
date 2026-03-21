import { createContext, useContext, useState, type ReactNode } from "react";

type StitchType = "STITCH" | "JUMP" | "TRIM" | "COLOR_CHANGE" | "END";
interface Stitch { x: number; y: number; type: StitchType; colorIndex: number; }
export interface ParsedDesign {
  stitches: Stitch[];
  colorCount: number;
  palette: string[];
  width: number; height: number;
  stitchCount: number;
  format: "DST" | "PES" | "PEC" | "JEF" | "EXP";
  label: string;
}

interface DesignState {
  design: ParsedDesign | null;
  editedColors: string[];
  fileName: string;
  fabric: "cloth" | "leather" | "fleece";
  customBg: string;
  useCustomBg: boolean;
}

interface DesignContextType extends DesignState {
  setDesign: (d: ParsedDesign | null) => void;
  setEditedColors: React.Dispatch<React.SetStateAction<string[]>>;
  setFileName: (n: string) => void;
  setFabric: (f: "cloth" | "leather" | "fleece") => void;
  setCustomBg: (c: string) => void;
  setUseCustomBg: (v: boolean) => void;
}

const DesignContext = createContext<DesignContextType | null>(null);

export function DesignProvider({ children }: { children: ReactNode }) {
  const [design, setDesign] = useState<ParsedDesign | null>(null);
  const [editedColors, setEditedColors] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [fabric, setFabric] = useState<"cloth" | "leather" | "fleece">("cloth");
  const [customBg, setCustomBg] = useState("#2a1a2a");
  const [useCustomBg, setUseCustomBg] = useState(false);

  return (
    <DesignContext.Provider value={{
      design, setDesign,
      editedColors, setEditedColors,
      fileName, setFileName,
      fabric, setFabric,
      customBg, setCustomBg,
      useCustomBg, setUseCustomBg,
    }}>
      {children}
    </DesignContext.Provider>
  );
}

export function useDesign() {
  const ctx = useContext(DesignContext);
  if (!ctx) throw new Error("useDesign must be inside DesignProvider");
  return ctx;
}
