import { useState, useRef, useCallback, useEffect } from "react";

function hexToHsv(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  const r = ((n >> 16) & 0xff) / 255;
  const g = ((n >> 8) & 0xff) / 255;
  const b = (n & 0xff) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d + 6) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

interface ColorPickerProps {
  color: string;
  onChange: (hex: string) => void;
  onClose: () => void;
}

export default function ColorPicker({ color, onChange, onClose }: ColorPickerProps) {
  const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv(color));
  const [hexInput, setHexInput] = useState(color.toUpperCase());
  const svRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<"sv" | "hue" | null>(null);

  useEffect(() => {
    setHexInput(hsvToHex(hsv[0], hsv[1], hsv[2]).toUpperCase());
    onChange(hsvToHex(hsv[0], hsv[1], hsv[2]));
  }, [hsv]);

  const handleSV = useCallback((e: MouseEvent | React.MouseEvent) => {
    const rect = svRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setHsv(prev => [prev[0], x, 1 - y]);
  }, []);

  const handleHue = useCallback((e: MouseEvent | React.MouseEvent) => {
    const rect = hueRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHsv(prev => [x * 360, prev[1], prev[2]]);
  }, []);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (draggingRef.current === "sv") handleSV(e);
      else if (draggingRef.current === "hue") handleHue(e);
    };
    const onUp = () => { draggingRef.current = null; };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
  }, [handleSV, handleHue]);

  const hueColor = hsvToHex(hsv[0], 1, 1);
  const currentHex = hsvToHex(hsv[0], hsv[1], hsv[2]);

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center" }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{ background: "#1a1f30", borderRadius: 12, padding: 14, width: 240, boxShadow: "0 8px 40px rgba(0,0,0,0.7)", border: "1px solid #2a3050" }}
        onClick={e => e.stopPropagation()}>

        <div ref={svRef} style={{
          width: "100%", height: 160, borderRadius: 8, cursor: "crosshair", position: "relative",
          background: `linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,${hueColor})`,
        }}
          onMouseDown={e => { draggingRef.current = "sv"; handleSV(e); }}>
          <div style={{
            position: "absolute",
            left: `${hsv[1] * 100}%`, top: `${(1 - hsv[2]) * 100}%`,
            width: 14, height: 14, borderRadius: "50%",
            border: "2.5px solid #fff", boxShadow: "0 1px 4px rgba(0,0,0,0.6)",
            transform: "translate(-50%,-50%)", pointerEvents: "none",
            background: currentHex,
          }} />
        </div>

        <div ref={hueRef} style={{
          width: "100%", height: 14, borderRadius: 7, marginTop: 10, cursor: "pointer", position: "relative",
          background: "linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)",
        }}
          onMouseDown={e => { draggingRef.current = "hue"; handleHue(e); }}>
          <div style={{
            position: "absolute",
            left: `${(hsv[0] / 360) * 100}%`, top: "50%",
            width: 16, height: 16, borderRadius: "50%",
            border: "2.5px solid #fff", boxShadow: "0 1px 4px rgba(0,0,0,0.5)",
            transform: "translate(-50%,-50%)", pointerEvents: "none",
            background: hueColor,
          }} />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
          <div style={{ width: 28, height: 28, borderRadius: 6, background: currentHex, border: "1.5px solid rgba(255,255,255,0.2)", flexShrink: 0 }} />
          <input
            type="text" value={hexInput} spellCheck={false}
            onChange={e => {
              const v = e.target.value;
              setHexInput(v);
              const clean = v.startsWith("#") ? v : "#" + v;
              if (/^#[0-9A-Fa-f]{6}$/.test(clean)) {
                setHsv(hexToHsv(clean));
              }
            }}
            style={{
              flex: 1, background: "#0d1117", border: "1px solid #2a3050", borderRadius: 6, color: "#e8e8f0",
              fontSize: 13, fontFamily: "monospace", fontWeight: 600, padding: "6px 10px", outline: "none", letterSpacing: 0.5,
            }}
          />
        </div>
      </div>
    </div>
  );
}
