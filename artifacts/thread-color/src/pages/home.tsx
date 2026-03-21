import { useState, useRef, useEffect, useCallback, useImperativeHandle, forwardRef, CSSProperties } from "react";
import { useLocation } from "wouter";
import { useTheme, mkTheme } from "@/contexts/ThemeContext";
import { useLock } from "@/contexts/LockContext";
import { detectChart, drawDebugOverlay, type DetectionResult } from "@/utils/chartDetector";
import { danhtuongColumns, DANTUONG_TOTAL } from "@/data/danhtuong-threads";
const API = "/api";

/* ─── DATA ─────────────────────────────────────────────────────── */
type ChartId = "ae" | "fj" | "ko" | "pt" | "uy";

const CHART_CONFIG: Record<ChartId, { imageW: number; imageH: number; topY: number; rowH: number }> = {
  ae: { imageW: 2539, imageH: 3307, topY: 200, rowH: 142 },
  fj: { imageW: 2539, imageH: 3307, topY: 200, rowH: 142 },
  ko: { imageW: 2539, imageH: 3307, topY: 200, rowH: 142 },
  pt: { imageW: 2747, imageH: 2954, topY: 165, rowH: 130 },
  uy: { imageW: 2539, imageH: 3307, topY: 200, rowH: 142 },
};

function rowYPct(chartId: ChartId, i: number) {
  const { topY, rowH, imageH } = CHART_CONFIG[chartId];
  return (topY + (i + 0.5) * rowH) / imageH;
}

const CHARTS: { id: ChartId; file: string; label: string; columns: { name: string; xPct: number; codes: string[] }[] }[] = [
  {
    id: "ae", file: "/thread-chart-ae.jpg", label: "Bảng A – E",
    columns: [
      { name: "A", xPct: 0.045, codes: ["G622","G661","G561","G666","G866","G861","G727","G735","G626","9003","5860","G683","G623","G924","G980","G724","G971","9001","G024","G624"] },
      { name: "B", xPct: 0.230, codes: ["G826","G755","5695","G771","5766","G955","G172","5763","G951","G725","G772","G625","G869","G763","G765","G778","G965","G678","9072","G987"] },
      { name: "C", xPct: 0.435, codes: ["G713","G818","G816","9030","G915","G815","G549","G819","5675","G948","G921","G548","G994","G721","G584","G990","G754","G734","G910","G993"] },
      { name: "D", xPct: 0.640, codes: ["G653","G882","G853","G752","G820","G817","G620","G777","G616","G952","G521","G621","5767","G588","G779","G919","G917","G508","5732","G984"] },
      { name: "E", xPct: 0.845, codes: ["G878","G509","G637","5566","G839","G838","G747","5629","00344","G681","G707","G986","G639","G786","G821","G781","G899","5634","G782","G783"] },
    ],
  },
  {
    id: "fj", file: "/thread-chart-fj.jpg", label: "Bảng F – J",
    columns: [
      { name: "F", xPct: 0.059, codes: ["G529","G629","G911","G731","G630","G627","G712","G711","G831","G631","G834","G832","G880","G633","G680","G922","G709","G787","5800","G710"] },
      { name: "G", xPct: 0.236, codes: ["G941","G998","G720","G785","G789","G788","G833","G719","G835","G635","5568","G982","5519","G638","G974","G981","G784","G567","G999","G887"] },
      { name: "H", xPct: 0.456, codes: ["G532","G830","G933","G943","9031","G930","5728","G722","G553","G634","G632","5602","G326","G642","G842","5510","G676","G566","G766","G767"] },
      { name: "I", xPct: 0.653, codes: ["G562","G531","G829","G934","5580","G843","G022","9171","G743","G966","5740","G967","G555","O0673","G976","G643","G944","G574","G844","5687"] },
      { name: "J", xPct: 0.852, codes: ["G550","G953","G874","G674","G628","G675","G542","G871","G528","5733","G828","G960","G671","G775","G961","G776","G964","G963","G975","G764"] },
    ],
  },
  {
    id: "ko", file: "/thread-chart-ko.jpg", label: "Bảng K – O",
    columns: [
      { name: "K", xPct: 0.076, codes: ["G692","9138","G594","G892","G932","G827","G893","9052","G694","G593","G895","G852","G977","G695","G577","G797","5801","G992","G896","G762"] },
      { name: "L", xPct: 0.250, codes: ["G647","G845","9141","G645","G847","G746","G799","G888","G846","G685","G991","G890","9102","G652","G868","G989","G849","G751","G580","G780"] },
      { name: "M", xPct: 0.461, codes: ["G541","G940","G748","G702","G900","G768","G648","G848","G968","G769","G770","G649","5620","G701","G749","G988","G650","G651","9091","O0555"] },
      { name: "N", xPct: 0.654, codes: ["G920","G552","G809","G684","G939","G568","G956","G706","G759","G790","G793","G757","G569","G969","G796","G756","G794","G957","G795","G905"] },
      { name: "O", xPct: 0.845, codes: ["G578","G668","G904","G879","G851","G979","G750","G703","G985","G970","G902","G903","G690","G704","G891","G677","G669","G996","G798","G705"] },
    ],
  },
  {
    id: "pt", file: "/thread-chart-pt.jpg", label: "Bảng P – T",
    columns: [
      { name: "P", xPct: 0.050, codes: ["G554","G723","G927","5776","G060","G938","G660","G573","G656","G926","9132","G527","G855","G884","G556","9086","G885","G729","G854","G736"] },
      { name: "Q", xPct: 0.235, codes: ["G526","G670","G870","G673","G538","G792","G791","G672","G726","G753","G773","G856","G898","G657","G973","G857","5788","G942","G658","G858"] },
      { name: "R", xPct: 0.440, codes: ["G686","G949","G822","G582","G682","G863","G738","G860","G535","G862","G728","G928","G730","G906","G758","G565","G958","G945","G654","5551"] },
      { name: "S", xPct: 0.645, codes: ["G592","G563","G687","G610","G810","G886","G811","G505","G718","G812","G611","5783","G545","00939","G761","G613","G612","G212","G918","G572"] },
      { name: "T", xPct: 0.845, codes: ["00919","G575","G615","G502","G840","G614","G740","G618","G689","G539","G662","G936","G741","G664","G619","G640","G544","G841","G760","G540"] },
    ],
  },
  {
    id: "uy", file: "/thread-chart-uy.jpg", label: "Bảng U – Y",
    columns: [
      { name: "U", xPct: 0.050, codes: ["G745","G663","G744","G929","G872","G659","G507","G641","G558","G559","G557","G859","G617","G997","G931","G560","G739","G564","G506","G589","G665"] },
      { name: "V", xPct: 0.195, codes: ["G803","G804","G801","G802","G805","G836","58954","G800","5596","601","602","603","604","605"] },
      { name: "W", xPct: 0.385, codes: ["G597","G909","G595","G908","G907","G954","G978","G946","G824","G925","G825","G923","G937","G972","G867","G883","5713","G599","G950","G850"] },
      { name: "X", xPct: 0.590, codes: ["701","702","703","704","705","706","707","708","709","710","711","GM801","GM802","GM803"] },
      { name: "Y", xPct: 0.810, codes: ["GM804","GM805","GM806","GM807","GM808","GM809","GM810","GM811","GM812"] },
    ],
  },
];

type Hit = { chartId: ChartId; col: string; row: number; code: string };

const ALL_CODES: Hit[] = CHARTS.flatMap(chart =>
  chart.columns.flatMap(col =>
    col.codes.map((code, row) => ({ chartId: chart.id, col: col.name, row, code }))
  )
);

function findCode(query: string): Hit | null {
  const q = query.trim().toUpperCase();
  if (!q) return null;
  return ALL_CODES.find(h => h.code.toUpperCase() === q) ?? null;
}

/** Extract potential thread codes from freeform text */
function extractCodes(text: string): string[] {
  const tokens = text.match(/GM\d{3}|[GOgo]?\d{3,5}|[GOgo]\d{3}/gi) ?? [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const t of tokens) {
    const upper = t.trim().toUpperCase();
    if (upper.length >= 3 && !seen.has(upper)) {
      seen.add(upper);
      result.push(upper);
    }
  }
  return result;
}

type Mode = "single" | "compare" | "scan";

/* ─── CHART IMAGE ──────────────────────────────────────────────── */
const SLOT_STYLES = [
  { border: "#f59e0b", anim: "pa" },
  { border: "#0ea5e9", anim: "pb" },
];
const SCAN_STYLE  = { border: "#f59e0b", anim: "pa" };
const FOCUSED_SCAN_STYLE = { border: "#059669", anim: "pc" };

type OffsetsMap = Record<string, { dx: number; dy: number }>;
let _serverOffsetsCache: Record<string, OffsetsMap> | null = null;
let _serverOffsetsFetching = false;
const _serverOffsetsListeners: Array<() => void> = [];

async function fetchAllOffsets(): Promise<Record<string, OffsetsMap>> {
  if (_serverOffsetsCache) return _serverOffsetsCache;
  if (_serverOffsetsFetching) {
    return new Promise(resolve => {
      _serverOffsetsListeners.push(() => resolve(_serverOffsetsCache ?? {}));
    });
  }
  _serverOffsetsFetching = true;
  try {
    const res = await fetch(`${API}/chart-offsets`);
    if (res.ok) {
      _serverOffsetsCache = await res.json();
      const keys = Object.keys(_serverOffsetsCache!);
      console.log(`[offsets] loaded ${keys.length} charts:`, keys.map(k => `${k}(${Object.keys(_serverOffsetsCache![k]).length})`).join(", "));
    } else {
      console.error(`[offsets] fetch failed: ${res.status}`);
      _serverOffsetsCache = {};
    }
  } catch (e) {
    console.error("[offsets] fetch error:", e);
    _serverOffsetsCache = {};
  }
  _serverOffsetsFetching = false;
  _serverOffsetsListeners.forEach(fn => fn());
  _serverOffsetsListeners.length = 0;
  return _serverOffsetsCache!;
}

const ADMIN_PW = "2025";

async function saveOffsetsToServer(chartId: string, offsets: OffsetsMap) {
  try {
    const res = await fetch(`${API}/chart-offsets/${chartId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "X-Admin-Password": ADMIN_PW },
      body: JSON.stringify({ offsets }),
    });
    if (res.ok) {
      if (_serverOffsetsCache) _serverOffsetsCache[chartId] = offsets;
      console.log(`[offsets] saved ${chartId}: ${Object.keys(offsets).length} badges`);
    } else {
      const err = await res.text();
      console.error(`[offsets] save failed ${chartId}: ${res.status} ${err}`);
    }
  } catch (e) {
    console.error(`[offsets] save error ${chartId}:`, e);
  }
}

async function deleteOffsetsFromServer(chartId: string) {
  try {
    const res = await fetch(`${API}/chart-offsets/${chartId}`, {
      method: "DELETE",
      headers: { "X-Admin-Password": ADMIN_PW },
    });
    if (res.ok && _serverOffsetsCache) delete _serverOffsetsCache[chartId];
  } catch {}
}

type ChartImageHandle = { autoCalibrate: () => Promise<void> };

const ChartImage = forwardRef<ChartImageHandle, { chart: typeof CHARTS[0]; pins: { hit: Hit; slotStyle: typeof SLOT_STYLES[0] }[]; focusedCode?: string | null; locked: boolean; resetSignal: number }>(function ChartImage({ chart, pins, focusedCode, locked, resetSignal }, ref) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [offsets, setOffsets] = useState<OffsetsMap>({});
  const [dragKey, setDragKey] = useState<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const autoCalibrate = useCallback(async () => {
    try {
      const imgEl = new Image();
      imgEl.crossOrigin = "anonymous";
      const imgSrc = `${import.meta.env.BASE_URL}${chart.file.replace(/^\//, "")}`;
      await new Promise<void>((resolve, reject) => {
        imgEl.onload = () => resolve();
        imgEl.onerror = reject;
        imgEl.src = imgSrc;
      });
      const W = imgEl.naturalWidth;
      const H = imgEl.naturalHeight;
      const cvs = document.createElement("canvas");
      cvs.width = W;
      cvs.height = H;
      const ctx = cvs.getContext("2d")!;
      ctx.drawImage(imgEl, 0, 0);
      const imageData = ctx.getImageData(0, 0, W, H);
      const det = detectChart(imageData);

      const newOffsets: OffsetsMap = {};
      const detCols = det.columns;
      const nCols = Math.min(chart.columns.length, detCols.length);

      for (let ci = 0; ci < nCols; ci++) {
        const col = chart.columns[ci];
        const detCol = detCols[ci];
        const nItems = Math.min(col.codes.length, detCol.matches.length);
        for (let ri = 0; ri < nItems; ri++) {
          const key = `badge-${col.name}-${ri}`;
          const m = detCol.matches[ri];
          const detectedXPct = m.labelCenter.x / W;
          const detectedYPct = m.swatchCenter.y / H;
          const hardcodedXPct = col.xPct;
          const hardcodedYPct = rowYPct(chart.id, ri);
          newOffsets[key] = {
            dx: detectedXPct - hardcodedXPct,
            dy: detectedYPct - hardcodedYPct,
          };
        }
      }

      setOffsets(newOffsets);
      await saveOffsetsToServer(chart.id, newOffsets);
    } catch (err) {
      console.error("Auto-calibrate failed:", err);
    }
  }, [chart]);

  useImperativeHandle(ref, () => ({ autoCalibrate }), [autoCalibrate]);

  useEffect(() => {
    fetchAllOffsets().then(all => {
      setOffsets(all[chart.id] ?? {});
    });
  }, [chart.id]);

  useEffect(() => {
    if (resetSignal > 0) {
      setOffsets({});
      deleteOffsetsFromServer(chart.id);
    }
  }, [resetSignal, chart.id]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const img = el.querySelector("img");
      if (img) setSize({ w: img.offsetWidth, h: img.offsetHeight });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const saveOffsets = useCallback((newOffsets: OffsetsMap) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveOffsetsToServer(chart.id, newOffsets);
    }, 500);
  }, [chart.id]);

  const pinnedCodes = new Set(pins.map(p => p.hit.code));
  const isFocusedScan = (code: string) => focusedCode != null && code === focusedCode;
  const getPinStyle = (code: string) => pins.find(p => p.hit.code === code)?.slotStyle;

  const handlePointerMove = useCallback((clientX: number, clientY: number) => {
    if (locked || !dragKey || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const xPct = (clientX - rect.left) / rect.width;
    const yPct = (clientY - rect.top) / rect.height;
    const parts = dragKey.split("-");
    const colName = parts[1];
    const row = parseInt(parts[2]);
    const col = chart.columns.find(c => c.name === colName);
    if (!col) return;
    const origX = col.xPct;
    const origY = rowYPct(chart.id, row);
    setOffsets(prev => {
      const next = { ...prev, [dragKey]: { dx: xPct - origX, dy: yPct - origY } };
      saveOffsets(next);
      return next;
    });
  }, [locked, dragKey, chart, saveOffsets]);

  return (
    <div style={{ overflow: "hidden", position: "relative", borderRadius: 14 }}>
      <div
        ref={wrapRef}
        style={{ position: "relative", cursor: !locked && dragKey ? "grabbing" : "default", userSelect: "none" }}
        onMouseMove={e => handlePointerMove(e.clientX, e.clientY)}
        onMouseUp={() => setDragKey(null)}
        onMouseLeave={() => setDragKey(null)}
        onTouchMove={e => { if (!locked && dragKey) { e.preventDefault(); handlePointerMove(e.touches[0].clientX, e.touches[0].clientY); } }}
        onTouchEnd={() => setDragKey(null)}
      >
        <img
          src={`${import.meta.env.BASE_URL}${chart.file.replace(/^\//, "")}`} alt={chart.label}
          style={{ display: "block", width: "100%", userSelect: "none", pointerEvents: "none" }}
          draggable={false}
          onLoad={() => {
            const img = wrapRef.current?.querySelector("img");
            if (img) setSize({ w: img.offsetWidth, h: img.offsetHeight });
          }}
        />
        {size.w > 0 && chart.columns.flatMap(col =>
          col.codes.map((code, row) => {
            const key = `badge-${col.name}-${row}`;
            const off = offsets[key] ?? { dx: 0, dy: 0 };
            const cx = (col.xPct + off.dx) * size.w;
            const cy = (rowYPct(chart.id, row) + off.dy) * size.h;
            const pinStyle = getPinStyle(code);
            const focused = isFocusedScan(code);
            const highlighted = pinnedCodes.has(code);
            const s = focused ? FOCUSED_SCAN_STYLE : (pinStyle ?? null);
            const isDragging = !locked && dragKey === key;
            const badgeH = Math.max(14, (CHART_CONFIG[chart.id].rowH * 0.52 / CHART_CONFIG[chart.id].imageH) * size.h);
            const fontSize = Math.max(8, Math.min(12, badgeH * 0.62));
            return (
              <div
                key={key}
                onMouseDown={e => { if (!locked) { e.preventDefault(); setDragKey(key); } }}
                onTouchStart={e => { if (!locked) { e.preventDefault(); setDragKey(key); } }}
                style={{
                  position: "absolute",
                  left: cx,
                  top: cy,
                  transform: "translate(-50%, -50%)",
                  padding: `${fontSize * 0.18}px ${fontSize * 0.55}px`,
                  borderRadius: 4,
                  fontSize,
                  fontWeight: highlighted || focused ? 800 : 700,
                  fontFamily: "monospace",
                  whiteSpace: "nowrap",
                  cursor: locked ? "default" : (isDragging ? "grabbing" : "grab"),
                  pointerEvents: locked ? "none" : "auto",
                  zIndex: isDragging ? 100 : (highlighted || focused) ? 10 : 1,
                  lineHeight: 1,
                  background: isDragging
                    ? "rgba(124,58,237,0.95)"
                    : focused
                      ? "rgba(5,150,105,0.92)"
                      : highlighted
                        ? (s?.border === "#0ea5e9" ? "rgba(14,165,233,0.92)" : "rgba(245,158,11,0.95)")
                        : "rgba(255,255,255,0.96)",
                  color: isDragging ? "#fff" : (highlighted || focused) ? "#fff" : "#111",
                  boxShadow: isDragging
                    ? "0 0 0 2px #7c3aed, 0 2px 8px rgba(124,58,237,0.4)"
                    : !locked
                      ? "0 0 0 1px #a78bfa, 0 1px 3px rgba(0,0,0,0.25)"
                      : (highlighted || focused)
                        ? `0 0 0 1.5px ${s?.border ?? "#f59e0b"}, 0 2px 10px ${s?.border ?? "#f59e0b"}99`
                        : "0 1px 3px rgba(0,0,0,0.25)",
                  animation: isDragging ? "none" : s ? `${s.anim} 1.4s ease-in-out infinite` : "none",
                  transition: isDragging ? "none" : "box-shadow 0.15s",
                }}
              >
                {code}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
});

/* ─── DANH TƯỜNG DATA ───────────────────────────────────────────── */
type DtGroupId = "dt01"|"dt02"|"dt03"|"dt04"|"dt05"|"dt06"|"dt07"|"dt08"|"dt09"|"dt10"|"dt11"|"dt12"|"dt13"|"dt14"|"dt15";
const DT_GROUPS: { id: DtGroupId; label: string; cols: number[]; img: string }[] = Array.from({ length: 15 }, (_, i) => {
  const start = i * 5 + 1;
  const end = start + 4;
  const imgNum = String(i + 1).padStart(2, "0");
  return {
    id: `dt${imgNum}` as DtGroupId,
    label: `Cột ${start} – ${end}`,
    cols: Array.from({ length: 5 }, (_, j) => start + j),
    img: `${import.meta.env.BASE_URL}charts/danhtuong/dt_${imgNum}.png`,
  };
});

type DtHit = { groupId: DtGroupId; gi: number; colNum: number; colIdx: number; row: number; code: string };
const DT_ALL_CODES: DtHit[] = DT_GROUPS.flatMap((grp, gi) =>
  grp.cols.flatMap((colNum, colIdx) =>
    (danhtuongColumns[colNum] || []).map((code, row) => ({ groupId: grp.id, gi, colNum, colIdx, row, code }))
  )
);

function findDtCode(query: string): DtHit | null {
  const q = query.trim().toUpperCase();
  if (!q) return null;
  return DT_ALL_CODES.find(h => h.code.toUpperCase() === q) ?? null;
}

function extractDtCodes(text: string): string[] {
  const tokens = text.match(/[A-Z]{1,3}\d{1,5}[A-Z0-9]*/gi) ?? [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tok of tokens) {
    const upper = tok.trim().toUpperCase();
    if (upper.length >= 2 && !seen.has(upper)) { seen.add(upper); result.push(upper); }
  }
  return result;
}

const DT_VERT_X = [0.055, 0.250, 0.450, 0.650, 0.850];
const DT_VERT_TOP = 0.038;
const DT_VERT_BOT = 0.970;
function dtBadgePos(_gi: number, colIdx: number, rowIdx: number, rowCount: number): { xPct: number; yPct: number } {
  const span = rowCount > 1 ? (DT_VERT_BOT - DT_VERT_TOP) / (rowCount - 1) : 0;
  return { xPct: DT_VERT_X[colIdx], yPct: DT_VERT_TOP + rowIdx * span };
}

/* ─── DT CHART IMAGE (full feature parity with Gingko ChartImage) ─ */
const DtChartImage = forwardRef<{ id: string }, {
  grp: typeof DT_GROUPS[number]; gi: number;
  pins: { hit: DtHit; slotStyle: typeof SLOT_STYLES[0] }[];
  focusedCode?: string | null;
  locked: boolean; resetSignal: number;
}>(function DtChartImage({ grp, gi, pins, focusedCode, locked, resetSignal }, _ref) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [offsets, setOffsets] = useState<OffsetsMap>({});
  const [dragKey, setDragKey] = useState<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    fetchAllOffsets().then(all => { setOffsets(all[grp.id] ?? {}); });
  }, [grp.id]);

  useEffect(() => {
    if (resetSignal > 0) { setOffsets({}); deleteOffsetsFromServer(grp.id); }
  }, [resetSignal, grp.id]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const img = el.querySelector("img");
      if (img) setSize({ w: img.offsetWidth, h: img.offsetHeight });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const saveOff = useCallback((newOff: OffsetsMap) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => { saveOffsetsToServer(grp.id, newOff); }, 500);
  }, [grp.id]);

  const handlePointerMove = useCallback((clientX: number, clientY: number) => {
    if (locked || !dragKey || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const xPct = (clientX - rect.left) / rect.width;
    const yPct = (clientY - rect.top) / rect.height;
    const parts = dragKey.split("-");
    const colNum = parseInt(parts[1]);
    const rowIdx = parseInt(parts[2]);
    const colIdx = grp.cols.indexOf(colNum);
    if (colIdx < 0) return;
    const codes = danhtuongColumns[colNum] || [];
    const orig = dtBadgePos(gi, colIdx, rowIdx, codes.length);
    setOffsets(prev => {
      const next = { ...prev, [dragKey]: { dx: xPct - orig.xPct, dy: yPct - orig.yPct } };
      saveOff(next);
      return next;
    });
  }, [locked, dragKey, grp, gi, saveOff]);

  const pinnedCodes = new Set(pins.map(p => p.hit.code));
  const isFocused = (code: string) => focusedCode != null && code === focusedCode;
  const getPinStyle = (code: string) => pins.find(p => p.hit.code === code)?.slotStyle;

  return (
    <div
      ref={wrapRef}
      style={{ position: "relative", cursor: !locked && dragKey ? "grabbing" : "default", userSelect: "none" }}
      onMouseMove={e => handlePointerMove(e.clientX, e.clientY)}
      onMouseUp={() => setDragKey(null)}
      onMouseLeave={() => setDragKey(null)}
      onTouchMove={e => { if (!locked && dragKey) { e.preventDefault(); handlePointerMove(e.touches[0].clientX, e.touches[0].clientY); } }}
      onTouchEnd={() => setDragKey(null)}
    >
      <img
        src={grp.img} alt={grp.label} loading="lazy"
        style={{ display: "block", width: "100%", userSelect: "none", pointerEvents: "none" }}
        draggable={false}
        onLoad={() => { const img = wrapRef.current?.querySelector("img"); if (img) setSize({ w: img.offsetWidth, h: img.offsetHeight }); }}
      />
      {size.w > 0 && grp.cols.map((colNum, colIdx) => {
        const codes = danhtuongColumns[colNum] || [];
        return codes.map((code, rowIdx) => {
          const key = `badge-${colNum}-${rowIdx}`;
          const off = offsets[key] ?? { dx: 0, dy: 0 };
          const orig = dtBadgePos(gi, colIdx, rowIdx, codes.length);
          const cx = (orig.xPct + off.dx) * size.w;
          const cy = (orig.yPct + off.dy) * size.h;
          const pinStyle = getPinStyle(code);
          const focused = isFocused(code);
          const highlighted = pinnedCodes.has(code);
          const s = focused ? FOCUSED_SCAN_STYLE : (pinStyle ?? null);
          const isDragging = !locked && dragKey === key;
          const badgeH = Math.max(12, ((DT_VERT_BOT - DT_VERT_TOP) / codes.length) * size.h * 0.55);
          const fontSize = Math.max(6, Math.min(11, badgeH * 0.65));
          return (
            <div
              key={key}
              onMouseDown={e => { if (!locked) { e.preventDefault(); setDragKey(key); } }}
              onTouchStart={e => { if (!locked) { e.preventDefault(); setDragKey(key); } }}
              style={{
                position: "absolute",
                left: cx, top: cy,
                transform: "translate(-50%, -50%)",
                padding: `${fontSize * 0.15}px ${fontSize * 0.45}px`,
                borderRadius: 3,
                fontSize,
                fontWeight: highlighted || focused ? 800 : 700,
                fontFamily: "monospace",
                whiteSpace: "nowrap",
                lineHeight: 1,
                cursor: locked ? "default" : (isDragging ? "grabbing" : "grab"),
                pointerEvents: locked ? "none" : "auto",
                zIndex: isDragging ? 100 : (highlighted || focused) ? 10 : 1,
                background: isDragging
                  ? "rgba(124,58,237,0.95)"
                  : focused
                    ? "rgba(5,150,105,0.92)"
                    : highlighted
                      ? (s?.border === "#0ea5e9" ? "rgba(14,165,233,0.92)" : "rgba(245,158,11,0.95)")
                      : "rgba(255,255,255,0.93)",
                color: isDragging ? "#fff" : (highlighted || focused) ? "#fff" : "#111",
                boxShadow: isDragging
                  ? "0 0 0 2px #7c3aed, 0 2px 8px rgba(124,58,237,0.4)"
                  : !locked
                    ? "0 0 0 1px #a78bfa, 0 1px 3px rgba(0,0,0,0.25)"
                    : (highlighted || focused)
                      ? `0 0 0 1.5px ${s?.border ?? "#f59e0b"}, 0 2px 10px ${s?.border ?? "#f59e0b"}99`
                      : "0 1px 3px rgba(0,0,0,0.25)",
                animation: isDragging ? "none" : s ? `${s.anim} 1.4s ease-in-out infinite` : "none",
                transition: isDragging ? "none" : "box-shadow 0.15s",
              }}
            >
              {code}
            </div>
          );
        });
      })}
    </div>
  );
});

/* ─── MAIN ──────────────────────────────────────────────────────── */
export default function Home() {
  const { isDark } = useTheme();
  const t = mkTheme(isDark);
  const { unlocked } = useLock();
  const [, navigate] = useLocation();
  const [brand, setBrand] = useState<"all" | "gingko" | "dantuong">(() => { const p = new URLSearchParams(window.location.search); return (p.get("brand") as any) || "all"; });
  const [mode, setMode] = useState<Mode>("single");
  const [q1, setQ1] = useState("");
  const [q2, setQ2] = useState("");
  const [scanText, setScanText] = useState("");
  const [foc1, setFoc1] = useState(false);
  const [foc2, setFoc2] = useState(false);
  const [focusedScan, setFocusedScan] = useState<Hit | null>(null);
  const [focusedDtScan, setFocusedDtScan] = useState<DtHit | null>(null);
  const [chartLocks, setChartLocks] = useState<Record<string, boolean>>({});
  const [chartResets, setChartResets] = useState<Record<string, number>>({});
  const dtChartRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [dtChartLocks, setDtChartLocks] = useState<Record<string, boolean>>({});
  const [dtChartResets, setDtChartResets] = useState<Record<string, number>>({});
  const isChartLocked = (id: string) => chartLocks[id] !== false;
  const isDtChartLocked = (id: string) => dtChartLocks[id] !== false;
  const [scrolled, setScrolled] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const chartRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const chartImageRefs = useRef<Record<string, ChartImageHandle | null>>({});
  const [calibrating, setCalibrating] = useState<Record<string, boolean>>({});
  const topRef = useRef<HTMLDivElement>(null);

  // OCR state
  const [ocrImg, setOcrImg] = useState<string | null>(null);
  const [ocrAnnotatedImg, setOcrAnnotatedImg] = useState<string | null>(null);
  const [ocrDebugImg, setOcrDebugImg] = useState<string | null>(null);
  const [ocrShowDebug, setOcrShowDebug] = useState(false);
  const [ocrStatus, setOcrStatus] = useState<"idle" | "running" | "done" | "error" | "badformat">("idle");
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrFoundCount, setOcrFoundCount] = useState(0);
  const ocrFileRef = useRef<HTMLInputElement>(null);
  const [ocrLabels, setOcrLabels] = useState<{ code: string; xPct: number; yPct: number }[]>([]);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const ocrImgContainerRef = useRef<HTMLDivElement>(null);

  interface OcrCol { label: string; codes: string[] }

  const loadImage = useCallback((src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    }), []);

  const annotateWithDetector = useCallback(async (
    imgUrl: string,
    ocrColumns: OcrCol[],
    debug: boolean
  ): Promise<{ labels: { code: string; xPct: number; yPct: number }[]; debugImg: string | null }> => {
    const img = await loadImage(imgUrl);
    const W = img.naturalWidth;
    const H = img.naturalHeight;

    const cvs = document.createElement("canvas");
    cvs.width = W;
    cvs.height = H;
    const ctx = cvs.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const imageData = ctx.getImageData(0, 0, W, H);
    const det: DetectionResult = detectChart(imageData);

    let debugDataUrl: string | null = null;
    if (debug) {
      const dbgCvs = document.createElement("canvas");
      dbgCvs.width = W;
      dbgCvs.height = H;
      const dbgCtx = dbgCvs.getContext("2d")!;
      dbgCtx.drawImage(img, 0, 0);
      drawDebugOverlay(dbgCtx, det);
      debugDataUrl = dbgCvs.toDataURL("image/jpeg", 0.92);
    }

    const labels: { code: string; xPct: number; yPct: number }[] = [];
    const detCols = det.columns;
    const nCols = Math.min(ocrColumns.length, detCols.length);

    for (let ci = 0; ci < nCols; ci++) {
      const ocrCodes = ocrColumns[ci].codes;
      const detCol = detCols[ci];
      const matches = detCol.matches;
      const nItems = Math.min(ocrCodes.length, matches.length);
      for (let ri = 0; ri < nItems; ri++) {
        const code = ocrCodes[ri];
        if (!code || !code.trim()) continue;
        const m = matches[ri];
        labels.push({
          code,
          xPct: m.labelCenter.x / W,
          yPct: m.swatchCenter.y / H,
        });
      }
    }

    return { labels, debugImg: debugDataUrl };
  }, [loadImage]);

  const resizeImage = useCallback(async (file: File, maxDim = 2400): Promise<{ base64: string; previewUrl: string }> => {
    const blobUrl = URL.createObjectURL(file);
    const img = await loadImage(blobUrl);
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    if (w > maxDim || h > maxDim) {
      const ratio = Math.min(maxDim / w, maxDim / h);
      w = Math.round(w * ratio);
      h = Math.round(h * ratio);
    }
    const cvs = document.createElement("canvas");
    cvs.width = w;
    cvs.height = h;
    const ctx = cvs.getContext("2d")!;
    ctx.drawImage(img, 0, 0, w, h);
    const dataUrl = cvs.toDataURL("image/jpeg", 0.88);
    const base64 = dataUrl.split(",")[1];
    return { base64, previewUrl: dataUrl };
  }, [loadImage]);

  const handleOcrFile = useCallback(async (file: File) => {
    const ALLOWED = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/heic", "image/heif"];
    const isImage = file.type.startsWith("image/") && ALLOWED.includes(file.type.toLowerCase());
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const isRaw = ["arw", "cr2", "cr3", "nef", "orf", "rw2", "dng", "raf"].includes(ext);
    if (isRaw || !isImage) {
      setOcrImg(null);
      setOcrAnnotatedImg(null);
      setOcrDebugImg(null);
      setOcrStatus("badformat");
      return;
    }
    setOcrImg(null);
    setOcrAnnotatedImg(null);
    setOcrDebugImg(null);
    setOcrStatus("running");
    setOcrProgress(0);
    try {
      setOcrProgress(10);
      const { base64, previewUrl } = await resizeImage(file);
      setOcrImg(previewUrl);
      setOcrProgress(40);
      const res = await fetch(`${API}/ocr-image`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: base64, mimeType: "image/jpeg" }),
      });
      setOcrProgress(85);
      if (!res.ok) throw new Error("API error");
      const data = await res.json() as { chart: string; columns: OcrCol[]; codes: string[] };
      const { columns, codes } = data;
      const codeText = codes.join(", ");
      setScanText(prev => prev ? prev + "\n" + codeText : codeText);
      setOcrFoundCount(codes.length);
      if (columns && columns.length > 0 && columns.some(c => c.codes?.length > 0)) {
        setOcrProgress(92);
        const { labels, debugImg } = await annotateWithDetector(previewUrl, columns, true);
        setOcrLabels(labels);
        setOcrAnnotatedImg("done");
        setOcrDebugImg(debugImg);
      }
      setOcrProgress(100);
      setOcrStatus("done");
    } catch {
      setOcrStatus("error");
    }
  }, [annotateWithDetector, resizeImage]);

  useEffect(() => {
    const el = document.querySelector(".page-scroll-root") ?? window;
    const handler = () => {
      const y = el === window ? window.scrollY : (el as HTMLElement).scrollTop;
      const nowScrolled = y > 80;
      setScrolled(nowScrolled);
      if (!nowScrolled) setCollapsed(false);
    };
    el.addEventListener("scroll", handler, { passive: true });
    return () => el.removeEventListener("scroll", handler);
  }, []);

  // Gingko hits
  const hit1 = findCode(q1);
  const hit2 = mode === "compare" ? findCode(q2) : null;

  // Gingko scan results
  const scanCodes = mode === "scan" ? extractCodes(scanText) : [];
  const scanFound = scanCodes.map(c => findCode(c)).filter(Boolean) as Hit[];
  const scanMissed = scanCodes.filter(c => !findCode(c));

  // Gingko pins
  const pins: { hit: Hit; slotStyle: typeof SLOT_STYLES[0] }[] = [];
  if (mode === "single" || mode === "compare") {
    if (hit1) pins.push({ hit: hit1, slotStyle: SLOT_STYLES[0] });
    if (hit2) pins.push({ hit: hit2, slotStyle: SLOT_STYLES[1] });
  } else if (mode === "scan") {
    scanFound.forEach(h => pins.push({ hit: h, slotStyle: SCAN_STYLE }));
  }

  // Danh tường hits
  const dtHit1 = brand === "dantuong" ? findDtCode(q1) : null;
  const dtHit2 = brand === "dantuong" && mode === "compare" ? findDtCode(q2) : null;

  // Danh tường scan results
  const dtScanCodes = brand === "dantuong" && mode === "scan" ? extractDtCodes(scanText) : [];
  const dtScanFound = dtScanCodes.map(c => findDtCode(c)).filter(Boolean) as DtHit[];
  const dtScanMissed = dtScanCodes.filter(c => !findDtCode(c));

  // Danh tường pins
  const dtPins: { hit: DtHit; slotStyle: typeof SLOT_STYLES[0] }[] = [];
  if (brand === "dantuong") {
    if (mode === "single" || mode === "compare") {
      if (dtHit1) dtPins.push({ hit: dtHit1, slotStyle: SLOT_STYLES[0] });
      if (dtHit2) dtPins.push({ hit: dtHit2, slotStyle: SLOT_STYLES[1] });
    } else if (mode === "scan") {
      dtScanFound.forEach(h => dtPins.push({ hit: h, slotStyle: SCAN_STYLE }));
    }
  }

  // scroll to chart when single/compare hit changes
  const firstHit = (mode !== "scan") ? (pins[0]?.hit ?? null) : null;
  const firstDtHit = (brand === "dantuong" && mode !== "scan") ? (dtPins[0]?.hit ?? null) : null;
  useEffect(() => {
    if (firstHit && brand !== "dantuong") {
      setTimeout(() => {
        chartRefs.current[firstHit.chartId]?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 200);
    }
  }, [firstHit?.chartId, firstHit?.col, firstHit?.row, brand]);

  useEffect(() => {
    if (firstDtHit) {
      setTimeout(() => {
        dtChartRefs.current[firstDtHit.groupId]?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 200);
    }
  }, [firstDtHit?.groupId, firstDtHit?.colNum, firstDtHit?.row]);

  // scroll to chart when scan chip is clicked
  useEffect(() => {
    if (focusedScan) {
      setTimeout(() => {
        chartRefs.current[focusedScan.chartId]?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 100);
    }
  }, [focusedScan]);

  useEffect(() => {
    if (focusedDtScan) {
      setTimeout(() => {
        dtChartRefs.current[focusedDtScan.groupId]?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 100);
    }
  }, [focusedDtScan]);

  const scrollToCode = useCallback((h: Hit) => {
    setFocusedScan(h);
  }, []);

  const scrollToDtCode = useCallback((h: DtHit) => {
    setFocusedDtScan(h);
  }, []);

  const switchMode = useCallback((m: Mode) => {
    setMode(m);
    setQ1(""); setQ2(""); setScanText(""); setFocusedScan(null); setFocusedDtScan(null);
    setOcrImg(null); setOcrAnnotatedImg(null); setOcrDebugImg(null); setOcrShowDebug(false); setOcrStatus("idle"); setOcrProgress(0); setOcrFoundCount(0);
  }, []);

  /* main tab style */
  const mainTab = (active: boolean, color: string) => ({
    flex: 1, padding: "9px 10px", border: "none",
    borderBottom: active ? `2.5px solid ${color}` : "2.5px solid transparent",
    marginBottom: -1, cursor: "pointer",
    fontSize: 13, fontWeight: active ? 700 : 500,
    color: active ? color : t.muted,
    background: "transparent", transition: "all 0.15s",
    whiteSpace: "nowrap" as const,
  });

  /* segmented control button */
  const segBtn = (active: boolean, color = "#059669"): CSSProperties => ({
    flex: 1, padding: "6px 8px", border: "none", cursor: "pointer",
    borderRadius: 7, fontSize: 12, fontWeight: active ? 700 : 500,
    background: active ? t.segActive : "transparent",
    color: active ? color : t.muted,
    boxShadow: active ? "0 1px 4px rgba(0,0,0,0.12), 0 0 0 0.5px rgba(0,0,0,0.04)" : "none",
    transition: "all 0.18s", whiteSpace: "nowrap" as const,
  });

  const inputBox = (focused: boolean, accent = "#f59e0b") => ({
    display: "flex", alignItems: "center", gap: 10,
    background: t.inputBg,
    border: `2px solid ${focused ? accent : t.inputBorder}`,
    borderRadius: 12, padding: "11px 14px",
    boxShadow: focused ? `0 0 0 4px ${accent}30` : "0 1px 4px rgba(0,0,0,0.07)",
    transition: "all 0.2s",
  });

  return (
    <div ref={topRef} style={{ minHeight: "100vh", background: t.bg, fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif" }}>

      {/* ── HERO ── */}
      <div style={{
        backgroundImage: "url(https://i.pinimg.com/736x/7b/ff/14/7bff148d3a7ce0c7d9efabd332745075.jpg)",
        backgroundSize: "cover", backgroundPosition: "center",
        padding: "28px 20px 48px", position: "relative", overflow: "hidden",
      }}>
        <div style={{ position: "absolute", inset: 0, background: "rgba(4,20,12,0.62)", zIndex: 0 }} />
        <div style={{ position: "absolute", top: -40, right: -40, width: 180, height: 180, borderRadius: "50%", background: "rgba(255,255,255,0.04)", zIndex: 0 }} />
        <div style={{ position: "absolute", bottom: -20, left: 20, width: 100, height: 100, borderRadius: "50%", background: "rgba(255,255,255,0.05)", zIndex: 0 }} />
        <div style={{ maxWidth: 960, margin: "0 auto", position: "relative", zIndex: 1, textAlign: "center" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "rgba(255,255,255,0.12)", borderRadius: 20, padding: "4px 14px", marginBottom: 14, fontSize: 11, color: "rgba(255,255,255,0.85)", letterSpacing: "0.1em", fontWeight: 700 }}>
            <img src={`${import.meta.env.BASE_URL}thienduc-logo.png`} alt="logo" style={{ width: 18, height: 18, objectFit: "contain", borderRadius: 3 }} />
            {new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" })}
          </div>
          <h1 style={{ margin: "0 0 6px", fontSize: 26, fontWeight: 800, color: "white", letterSpacing: "-0.02em" }}>
            Tra Cứu Màu Chỉ Thêu
          </h1>
        </div>
      </div>

      {/* ── MAIN CARD ── */}
      <div style={{
        position: "sticky", top: 0, zIndex: 50,
        background: scrolled ? t.scrolledNavBg : "transparent",
        paddingTop: scrolled ? 8 : 0,
        transition: "background 0.2s, padding 0.2s",
      }}>
      <div style={{ maxWidth: 960, margin: scrolled ? "0 auto" : "-28px auto 0", padding: "0 16px", position: "relative", zIndex: 10, transition: "margin 0.2s" }}>
        <div style={{
          background: t.card,
          borderRadius: scrolled ? "0 0 20px 20px" : 20,
          padding: "16px 20px",
          boxShadow: scrolled
            ? "0 4px 20px rgba(0,0,0,0.15)"
            : "0 8px 40px rgba(0,0,0,0.13), 0 2px 8px rgba(0,0,0,0.06)",
          transition: "border-radius 0.2s, box-shadow 0.2s",
        }}>

          {/* ── NAV: tier-1 main sections ── */}
          {!collapsed && (
            <div style={{ marginBottom: 0 }}>
              {/* Tier 1 — three main tabs */}
              <div style={{ display: "flex", borderBottom: `1px solid ${t.border}`, marginBottom: 12, alignItems: "center" }}>
                <button onClick={() => navigate("/fabrics")} style={mainTab(false, "#d97706")}>
                  🎨 Danh mục vải
                </button>
                <button style={mainTab(true, "#059669")}>
                  🧵 Danh mục màu chỉ
                </button>
                <button onClick={() => navigate("/viewer")} style={mainTab(false, "#6d28d9")}>
                  📁 File thêu
                </button>
              </div>

              {/* 2-column layout: Left = filters, Right = mode */}
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <div style={{ flex: "1 1 280px", minWidth: 0, display: "flex", background: t.seg, borderRadius: 9, padding: 3, gap: 2 }}>
                  <button style={segBtn(brand === "all", "#374151")} onClick={() => setBrand("all")}>Tất cả</button>
                  <button style={segBtn(brand === "gingko", "#059669")} onClick={() => setBrand("gingko")}>🧵 GINGKO</button>
                  <button style={segBtn(brand === "dantuong", "#3b82f6")} onClick={() => setBrand("dantuong")}>🪡 Danh tường</button>
                </div>
                <div style={{ flex: "1 1 280px", minWidth: 0, display: "flex", background: t.seg, borderRadius: 9, padding: 3, gap: 2 }}>
                  <button style={segBtn(mode === "single", "#059669")} onClick={() => switchMode("single")}>🔍 Tìm mã</button>
                  <button style={segBtn(mode === "compare", "#0ea5e9")} onClick={() => switchMode("compare")}>↔️ So sánh</button>
                  <button style={segBtn(mode === "scan", "#7c3aed")} onClick={() => switchMode("scan")}>📋 Quét DS</button>
                </div>
              </div>
              <div style={{ height: 12 }} />
            </div>
          )}

          {/* ── GINGKO MODE CONTENT ── */}
          {brand !== "dantuong" && (<>

          {/* ── SINGLE MODE ── */}
          {mode === "single" && (
            <>
              <div style={inputBox(foc1)}>
                <span style={{ fontSize: 16 }}>🟡</span>
                <input
                  autoFocus
                  type="search" value={q1}
                  onChange={e => setQ1(e.target.value)}
                  onFocus={() => setFoc1(true)} onBlur={() => setFoc1(false)}
                  placeholder="Nhập mã màu: G622, 5860, 9030..."
                  style={{ flex: 1, border: "none", outline: "none", fontSize: 16, color: t.text, background: "transparent", fontFamily: "monospace", fontWeight: 600 }}
                />
                {q1 && <button onClick={() => setQ1("")} style={{ border: "none", background: t.seg, color: t.text2, borderRadius: "50%", width: 22, height: 22, cursor: "pointer", fontSize: 12, padding: 0 }}>✕</button>}
                {scrolled && (
                  <button onClick={() => setCollapsed(c => !c)} title={collapsed ? "Mở rộng" : "Thu gọn"} style={{ border: `1.5px solid ${t.border}`, background: collapsed ? "#f0fdf4" : t.card, borderRadius: 16, padding: "3px 9px", cursor: "pointer", fontSize: 12, color: collapsed ? "#059669" : t.text2, fontWeight: 700, whiteSpace: "nowrap", flexShrink: 0 }}>
                    {collapsed ? "▼" : "▲"}
                  </button>
                )}
              </div>
              {!collapsed && q1 && (
                <div style={{ marginTop: 12 }}>
                  {hit1 ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 10, background: "#fef3c7", border: "1.5px solid #fde68a", borderRadius: 10, padding: "10px 14px" }}>
                      <span style={{ fontSize: 20 }}>✅</span>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: "#92400e", fontFamily: "monospace" }}>{hit1.code}</div>
                        <div style={{ fontSize: 12, color: "#78716c" }}>Cột <b>{hit1.col}</b> · Hàng <b>{hit1.row + 1}</b> · {hit1.chartId === "fj" ? "Bảng F–J" : "Bảng K–O"}</div>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: "flex", alignItems: "center", gap: 10, background: "#fef2f2", border: "1.5px solid #fecaca", borderRadius: 10, padding: "10px 14px" }}>
                      <span style={{ fontSize: 20 }}>❌</span>
                      <div style={{ fontSize: 13, color: "#dc2626" }}>Không tìm thấy mã &ldquo;{q1}&rdquo;</div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* ── COMPARE MODE ── */}
          {mode === "compare" && (
            <>
              <div style={inputBox(foc1)}>
                <span style={{ fontSize: 16 }}>🟡</span>
                <input
                  autoFocus type="search" value={q1}
                  onChange={e => setQ1(e.target.value)}
                  onFocus={() => setFoc1(true)} onBlur={() => setFoc1(false)}
                  placeholder="Mã màu 1..."
                  style={{ flex: 1, border: "none", outline: "none", fontSize: 15, color: t.text, background: "transparent", fontFamily: "monospace", fontWeight: 600 }}
                />
                {q1 && <button onClick={() => setQ1("")} style={{ border: "none", background: t.seg, color: t.text2, borderRadius: "50%", width: 22, height: 22, cursor: "pointer", fontSize: 12, padding: 0 }}>✕</button>}
                {scrolled && (
                  <button onClick={() => setCollapsed(c => !c)} title={collapsed ? "Mở rộng" : "Thu gọn"} style={{ border: `1.5px solid ${t.border}`, background: collapsed ? "#f0fdf4" : t.card, borderRadius: 16, padding: "3px 9px", cursor: "pointer", fontSize: 12, color: collapsed ? "#059669" : t.text2, fontWeight: 700, whiteSpace: "nowrap", flexShrink: 0 }}>
                    {collapsed ? "▼" : "▲"}
                  </button>
                )}
              </div>
              {!collapsed && (<>
              <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "10px 0" }}>
                <div style={{ flex: 1, height: 1, background: t.border }} />
                <span style={{ fontSize: 11, color: t.muted, fontWeight: 700 }}>SO SÁNH VỚI</span>
                <div style={{ flex: 1, height: 1, background: t.border }} />
              </div>
              <div style={inputBox(foc2, "#0ea5e9")}>
                <span style={{ fontSize: 16 }}>🔵</span>
                <input
                  type="search" value={q2}
                  onChange={e => setQ2(e.target.value)}
                  onFocus={() => setFoc2(true)} onBlur={() => setFoc2(false)}
                  placeholder="Mã màu 2..."
                  style={{ flex: 1, border: "none", outline: "none", fontSize: 15, color: t.text, background: "transparent", fontFamily: "monospace", fontWeight: 600 }}
                />
                {q2 && <button onClick={() => setQ2("")} style={{ border: "none", background: t.seg, color: t.text2, borderRadius: "50%", width: 22, height: 22, cursor: "pointer", fontSize: 12, padding: 0 }}>✕</button>}
              </div>

              {/* result chips */}
              {(q1 || q2) && (
                <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                  {[{ q: q1, h: hit1, icon: "🟡", bg: "#fef3c7", bd: "#fde68a", lbl: "#92400e" }, { q: q2, h: hit2, icon: "🔵", bg: "#e0f2fe", bd: "#bae6fd", lbl: "#075985" }]
                    .filter(x => x.q)
                    .map((x, i) => (
                      <div key={i} style={{ flex: 1, minWidth: 120, background: x.h ? x.bg : "#fef2f2", border: `1.5px solid ${x.h ? x.bd : "#fecaca"}`, borderRadius: 10, padding: "8px 12px", display: "flex", alignItems: "center", gap: 8 }}>
                        <span>{x.h ? x.icon : "❌"}</span>
                        {x.h ? (
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: x.lbl, fontFamily: "monospace" }}>{x.h.code}</div>
                            <div style={{ fontSize: 11, color: "#6b7280" }}>Cột {x.h.col} · Hàng {x.h.row + 1}</div>
                          </div>
                        ) : <div style={{ fontSize: 12, color: "#dc2626" }}>Không tìm thấy</div>}
                      </div>
                    ))}
                </div>
              )}
              {hit1 && hit2 && (
                <div style={{ marginTop: 10, background: "linear-gradient(135deg,#fef3c7,#e0f2fe)", border: "1.5px solid #fde68a", borderRadius: 10, padding: "10px 14px", display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, color: "#374151" }}>
                  ↔️ So sánh <span style={{ background: "#fde68a", borderRadius: 6, padding: "1px 8px", fontFamily: "monospace" }}>{hit1.code}</span> với <span style={{ background: "#bae6fd", borderRadius: 6, padding: "1px 8px", fontFamily: "monospace" }}>{hit2.code}</span>
                </div>
              )}
            </>)}
            </>
          )}

          {/* ── SCAN MODE ── */}
          {!collapsed && mode === "scan" && (
            <>
              {/* ── OCR image upload ── */}
              <input
                ref={ocrFileRef}
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp,image/heic,image/heif"
                style={{ display: "none" }}
                onChange={e => { if (e.target.files?.[0]) handleOcrFile(e.target.files[0]); e.target.value = ""; }}
              />
              <div style={{ marginBottom: 12 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <button
                    onClick={() => ocrFileRef.current?.click()}
                    disabled={ocrStatus === "running"}
                    style={{
                      display: "inline-flex", alignItems: "center", gap: 6,
                      padding: "7px 14px", border: "1.5px solid #7c3aed",
                      borderRadius: 10, cursor: ocrStatus === "running" ? "not-allowed" : "pointer",
                      background: ocrStatus === "running" ? "#ede9fe" : "#f5f3ff",
                      color: "#6d28d9", fontSize: 13, fontWeight: 700,
                      transition: "all 0.15s",
                      opacity: ocrStatus === "running" ? 0.7 : 1,
                    }}
                  >
                    ✨ {ocrStatus === "running" ? `AI đang đọc... ${ocrProgress}%` : "Nhận diện từ ảnh (AI)"}
                  </button>
                  {ocrImg && ocrStatus !== "running" && (
                    <button
                      onClick={() => { setOcrImg(null); setOcrAnnotatedImg(null); setOcrDebugImg(null); setOcrShowDebug(false); setOcrStatus("idle"); setOcrProgress(0); setOcrFoundCount(0); setOcrLabels([]); }}
                      style={{ border: "none", background: "transparent", color: "#9ca3af", cursor: "pointer", fontSize: 12, padding: "4px 6px", borderRadius: 6 }}
                    >✕ Xoá ảnh</button>
                  )}
                  {ocrDebugImg && ocrStatus === "done" && (
                    <button
                      onClick={() => setOcrShowDebug(d => !d)}
                      style={{
                        border: `1.5px solid ${ocrShowDebug ? "#f59e0b" : "#d1d5db"}`,
                        background: ocrShowDebug ? "#fef3c7" : "#f9fafb",
                        color: ocrShowDebug ? "#92400e" : "#6b7280",
                        cursor: "pointer", fontSize: 11, fontWeight: 700,
                        padding: "4px 10px", borderRadius: 8,
                        transition: "all 0.15s",
                      }}
                    >{ocrShowDebug ? "🔍 Debug ON" : "🔍 Debug"}</button>
                  )}
                </div>

                {ocrStatus === "running" && (
                  <div style={{ marginTop: 8, height: 6, background: "#ede9fe", borderRadius: 4, overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${ocrProgress}%`, background: "linear-gradient(90deg,#7c3aed,#a78bfa)", borderRadius: 4, transition: "width 0.3s" }} />
                  </div>
                )}

                {ocrStatus === "done" && (
                  <div style={{ marginTop: 8, fontSize: 12, color: "#15803d", fontWeight: 600 }}>
                    ✅ AI nhận diện được {ocrFoundCount} mã chỉ — đã thêm vào ô bên dưới
                  </div>
                )}
                {ocrStatus === "error" && (
                  <div style={{ marginTop: 8, fontSize: 12, color: "#dc2626", fontWeight: 600 }}>
                    ❌ Không thể đọc ảnh. Thử lại hoặc nhập mã thủ công.
                  </div>
                )}
                {ocrStatus === "badformat" && (
                  <div style={{ marginTop: 8, padding: "10px 14px", background: "#fef2f2", border: "1.5px solid #fca5a5", borderRadius: 10, fontSize: 12, color: "#991b1b", lineHeight: 1.7 }}>
                    <strong>⚠️ Định dạng ảnh không hỗ trợ</strong><br />
                    File RAW (.ARW, .CR2, .NEF…) từ máy ảnh chuyên nghiệp không dùng được trực tiếp.<br />
                    <strong>Cách khắc phục:</strong><br />
                    &nbsp;• Chụp bằng điện thoại → ảnh JPEG tự động ✓<br />
                    &nbsp;• Hoặc mở file RAW trong Lightroom / Photos → Xuất sang JPEG rồi upload<br />
                    &nbsp;• Định dạng chấp nhận: <code style={{ background: "#fee2e2", padding: "1px 4px", borderRadius: 3 }}>JPEG · PNG · WEBP · HEIC</code>
                  </div>
                )}

                {ocrImg && (
                  <div
                    ref={ocrImgContainerRef}
                    style={{ marginTop: 8, position: "relative", display: "inline-block", borderRadius: 10, overflow: "hidden", border: `1.5px solid ${ocrAnnotatedImg ? "#7c3aed" : "#c4b5fd"}`, cursor: draggingIdx !== null ? "grabbing" : "default", userSelect: "none", width: "100%" }}
                    onMouseMove={e => {
                      if (draggingIdx === null) return;
                      const rect = ocrImgContainerRef.current?.getBoundingClientRect();
                      if (!rect) return;
                      const xPct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      const yPct = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                      setOcrLabels(prev => prev.map((lb, i) => i === draggingIdx ? { ...lb, xPct, yPct } : lb));
                    }}
                    onMouseUp={() => setDraggingIdx(null)}
                    onMouseLeave={() => setDraggingIdx(null)}
                    onTouchMove={e => {
                      if (draggingIdx === null) return;
                      const rect = ocrImgContainerRef.current?.getBoundingClientRect();
                      if (!rect) return;
                      const touch = e.touches[0];
                      const xPct = Math.max(0, Math.min(1, (touch.clientX - rect.left) / rect.width));
                      const yPct = Math.max(0, Math.min(1, (touch.clientY - rect.top) / rect.height));
                      setOcrLabels(prev => prev.map((lb, i) => i === draggingIdx ? { ...lb, xPct, yPct } : lb));
                    }}
                    onTouchEnd={() => setDraggingIdx(null)}
                  >
                    <img
                      src={ocrShowDebug && ocrDebugImg ? ocrDebugImg : ocrImg}
                      alt={ocrShowDebug ? "Debug overlay" : "OCR source"}
                      style={{ display: "block", width: "100%", pointerEvents: "none" }}
                      draggable={false}
                    />
                    {!ocrShowDebug && ocrLabels.map((lb, i) => (
                      <div
                        key={`ocr-lb-${i}`}
                        onMouseDown={e => { e.preventDefault(); setDraggingIdx(i); }}
                        onTouchStart={e => { e.preventDefault(); setDraggingIdx(i); }}
                        style={{
                          position: "absolute",
                          left: `${lb.xPct * 100}%`,
                          top: `${lb.yPct * 100}%`,
                          transform: "translate(-50%, -50%)",
                          background: draggingIdx === i ? "rgba(124,58,237,0.95)" : "rgba(255,255,255,0.94)",
                          color: draggingIdx === i ? "#fff" : "#111",
                          padding: "1px 5px",
                          borderRadius: 4,
                          fontSize: 10,
                          fontWeight: 700,
                          fontFamily: "monospace",
                          whiteSpace: "nowrap",
                          cursor: draggingIdx === i ? "grabbing" : "grab",
                          boxShadow: draggingIdx === i ? "0 0 0 2px #7c3aed, 0 2px 8px rgba(124,58,237,0.4)" : "0 1px 3px rgba(0,0,0,0.3)",
                          zIndex: draggingIdx === i ? 50 : 10,
                          lineHeight: 1.3,
                          transition: draggingIdx === i ? "none" : "box-shadow 0.15s",
                        }}
                      >
                        {lb.code}
                      </div>
                    ))}
                    {ocrStatus === "running" && (
                      <div style={{ position: "absolute", inset: 0, background: "rgba(109,40,217,0.22)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <span style={{ background: "rgba(109,40,217,0.85)", color: "white", borderRadius: 8, padding: "4px 12px", fontSize: 13, fontWeight: 700 }}>
                          {ocrProgress}%
                        </span>
                      </div>
                    )}
                    {ocrLabels.length > 0 && !ocrShowDebug && (
                      <div style={{ position: "absolute", bottom: 6, right: 6, display: "flex", gap: 6, alignItems: "center" }}>
                        <span style={{ background: "rgba(109,40,217,0.85)", color: "white", borderRadius: 6, padding: "2px 8px", fontSize: 10, fontWeight: 700 }}>
                          {ocrLabels.length} mã · kéo để di chuyển
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <p style={{ margin: "0 0 10px", fontSize: 13, color: "#6b7280", lineHeight: 1.5 }}>
                Hoặc dán danh sách mã chỉ vào đây (ví dụ: <span style={{ fontFamily: "monospace", background: "#f1f5f9", padding: "1px 6px", borderRadius: 4 }}>G721, G921, 5675</span>). App sẽ tìm và khoanh tất cả mã trên bảng.
              </p>
              <textarea
                autoFocus
                value={scanText}
                onChange={e => setScanText(e.target.value)}
                placeholder={"Ví dụ:\nR=G721, P=G921, Y=5675\nC=G915, C=9030, B=G826"}
                rows={4}
                style={{
                  width: "100%", border: `2px solid ${t.inputBorder}`, borderRadius: 12, padding: "12px 14px",
                  fontSize: 14, fontFamily: "monospace", color: t.text, resize: "vertical",
                  outline: "none", boxSizing: "border-box", lineHeight: 1.6,
                  background: t.inputBg, transition: "border 0.2s",
                }}
                onFocus={e => e.target.style.borderColor = "#7c3aed"}
                onBlur={e => e.target.style.borderColor = t.inputBorder}
              />

              {scanCodes.length > 0 && (
                <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {scanFound.length > 0 && (
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#f0fdf4", border: "1.5px solid #86efac", borderRadius: 10, padding: "7px 12px" }}>
                      <span style={{ fontSize: 15 }}>✅</span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: "#15803d" }}>
                        {scanFound.length} mã tìm thấy
                      </span>
                      <span style={{ fontSize: 11, color: "#6b7280" }}>→ xem danh sách bên phải</span>
                    </div>
                  )}
                  {scanMissed.length > 0 && (
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: "#dc2626", marginBottom: 5, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                        ❌ Không có trong bảng
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                        {scanMissed.map((c, i) => (
                          <span key={i} style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 7, padding: "3px 9px", fontSize: 11, fontWeight: 600, color: "#dc2626", fontFamily: "monospace" }}>
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          </>)}

          {/* ── DANH TƯỜNG MODE CONTENT ── */}
          {brand === "dantuong" && (<>

          {mode === "single" && (
            <>
              <div style={inputBox(foc1, "#3b82f6")}>
                <span style={{ fontSize: 16 }}>🪡</span>
                <input
                  autoFocus type="search" value={q1}
                  onChange={e => setQ1(e.target.value)}
                  onFocus={() => setFoc1(true)} onBlur={() => setFoc1(false)}
                  placeholder="Nhập mã chỉ: D538, DT540, ST101..."
                  style={{ flex: 1, border: "none", outline: "none", fontSize: 16, color: t.text, background: "transparent", fontFamily: "monospace", fontWeight: 600 }}
                />
                {q1 && <button onClick={() => setQ1("")} style={{ border: "none", background: t.seg, color: t.text2, borderRadius: "50%", width: 22, height: 22, cursor: "pointer", fontSize: 12, padding: 0 }}>✕</button>}
                {scrolled && (
                  <button onClick={() => setCollapsed(c => !c)} title={collapsed ? "Mở rộng" : "Thu gọn"} style={{ border: `1.5px solid ${t.border}`, background: collapsed ? "#eff6ff" : t.card, borderRadius: 16, padding: "3px 9px", cursor: "pointer", fontSize: 12, color: collapsed ? "#3b82f6" : t.text2, fontWeight: 700, whiteSpace: "nowrap", flexShrink: 0 }}>
                    {collapsed ? "▼" : "▲"}
                  </button>
                )}
              </div>
              {!collapsed && q1 && (
                <div style={{ marginTop: 12 }}>
                  {dtHit1 ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 10, background: "#dbeafe", border: "1.5px solid #93c5fd", borderRadius: 10, padding: "10px 14px" }}>
                      <span style={{ fontSize: 20 }}>✅</span>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: "#1e40af", fontFamily: "monospace" }}>{dtHit1.code}</div>
                        <div style={{ fontSize: 12, color: "#6b7280" }}>Cột <b>{dtHit1.colNum}</b> · Hàng <b>{dtHit1.row + 1}</b> · {DT_GROUPS[dtHit1.gi].label}</div>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: "flex", alignItems: "center", gap: 10, background: "#fef2f2", border: "1.5px solid #fecaca", borderRadius: 10, padding: "10px 14px" }}>
                      <span style={{ fontSize: 20 }}>❌</span>
                      <div style={{ fontSize: 13, color: "#dc2626" }}>Không tìm thấy mã &ldquo;{q1}&rdquo;</div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {mode === "compare" && (
            <>
              <div style={inputBox(foc1, "#3b82f6")}>
                <span style={{ fontSize: 16 }}>🪡</span>
                <input autoFocus type="search" value={q1}
                  onChange={e => setQ1(e.target.value)}
                  onFocus={() => setFoc1(true)} onBlur={() => setFoc1(false)}
                  placeholder="Mã chỉ 1..."
                  style={{ flex: 1, border: "none", outline: "none", fontSize: 15, color: t.text, background: "transparent", fontFamily: "monospace", fontWeight: 600 }}
                />
                {q1 && <button onClick={() => setQ1("")} style={{ border: "none", background: t.seg, color: t.text2, borderRadius: "50%", width: 22, height: 22, cursor: "pointer", fontSize: 12, padding: 0 }}>✕</button>}
                {scrolled && (
                  <button onClick={() => setCollapsed(c => !c)} title={collapsed ? "Mở rộng" : "Thu gọn"} style={{ border: `1.5px solid ${t.border}`, background: collapsed ? "#eff6ff" : t.card, borderRadius: 16, padding: "3px 9px", cursor: "pointer", fontSize: 12, color: collapsed ? "#3b82f6" : t.text2, fontWeight: 700, whiteSpace: "nowrap", flexShrink: 0 }}>
                    {collapsed ? "▼" : "▲"}
                  </button>
                )}
              </div>
              {!collapsed && (<>
              <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "10px 0" }}>
                <div style={{ flex: 1, height: 1, background: t.border }} />
                <span style={{ fontSize: 11, color: t.muted, fontWeight: 700 }}>SO SÁNH VỚI</span>
                <div style={{ flex: 1, height: 1, background: t.border }} />
              </div>
              <div style={inputBox(foc2, "#0ea5e9")}>
                <span style={{ fontSize: 16 }}>🔵</span>
                <input type="search" value={q2}
                  onChange={e => setQ2(e.target.value)}
                  onFocus={() => setFoc2(true)} onBlur={() => setFoc2(false)}
                  placeholder="Mã chỉ 2..."
                  style={{ flex: 1, border: "none", outline: "none", fontSize: 15, color: t.text, background: "transparent", fontFamily: "monospace", fontWeight: 600 }}
                />
                {q2 && <button onClick={() => setQ2("")} style={{ border: "none", background: t.seg, color: t.text2, borderRadius: "50%", width: 22, height: 22, cursor: "pointer", fontSize: 12, padding: 0 }}>✕</button>}
              </div>
              {(q1 || q2) && (
                <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                  {[{ q: q1, h: dtHit1, icon: "🪡", bg: "#dbeafe", bd: "#93c5fd", lbl: "#1e40af" }, { q: q2, h: dtHit2, icon: "🔵", bg: "#e0f2fe", bd: "#bae6fd", lbl: "#075985" }]
                    .filter(x => x.q)
                    .map((x, i) => (
                      <div key={i} style={{ flex: 1, minWidth: 120, background: x.h ? x.bg : "#fef2f2", border: `1.5px solid ${x.h ? x.bd : "#fecaca"}`, borderRadius: 10, padding: "8px 12px", display: "flex", alignItems: "center", gap: 8 }}>
                        <span>{x.h ? x.icon : "❌"}</span>
                        {x.h ? (
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: x.lbl, fontFamily: "monospace" }}>{x.h.code}</div>
                            <div style={{ fontSize: 11, color: "#6b7280" }}>Cột {x.h.colNum} · Hàng {x.h.row + 1}</div>
                          </div>
                        ) : <div style={{ fontSize: 12, color: "#dc2626" }}>Không tìm thấy</div>}
                      </div>
                    ))}
                </div>
              )}
              {dtHit1 && dtHit2 && (
                <div style={{ marginTop: 10, background: "linear-gradient(135deg,#dbeafe,#e0f2fe)", border: "1.5px solid #93c5fd", borderRadius: 10, padding: "10px 14px", display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, color: "#374151" }}>
                  ↔️ So sánh <span style={{ background: "#93c5fd", borderRadius: 6, padding: "1px 8px", fontFamily: "monospace" }}>{dtHit1.code}</span> với <span style={{ background: "#bae6fd", borderRadius: 6, padding: "1px 8px", fontFamily: "monospace" }}>{dtHit2.code}</span>
                </div>
              )}
              </>)}
            </>
          )}

          {!collapsed && mode === "scan" && (
            <>
              <div style={{ position: "relative" }}>
                <textarea
                  value={scanText} onChange={e => setScanText(e.target.value)}
                  placeholder="Dán danh sách mã chỉ Danh tường: D538, DT540, D50001..."
                  style={{ width: "100%", minHeight: 60, padding: "10px 12px", fontSize: 13, fontFamily: "monospace", fontWeight: 600, color: t.text, background: t.inputBg, border: `2px solid ${t.inputBorder}`, borderRadius: 12, outline: "none", resize: "vertical" }}
                />
              </div>
              {dtScanFound.length > 0 && (
                <div style={{ display: "flex", gap: 12, marginTop: 10, flexWrap: "wrap", alignItems: "flex-start" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, background: "#eff6ff", border: "1px solid #93c5fd", borderRadius: 8, padding: "6px 10px" }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: "#1e40af" }}>
                      {dtScanFound.length} mã tìm thấy
                    </span>
                    <span style={{ fontSize: 11, color: "#6b7280" }}>→ xem danh sách bên phải</span>
                  </div>
                  {dtScanMissed.length > 0 && (
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: "#dc2626", marginBottom: 5, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                        ❌ Không có trong bảng
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                        {dtScanMissed.map((c, i) => (
                          <span key={i} style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 7, padding: "3px 9px", fontSize: 11, fontWeight: 600, color: "#dc2626", fontFamily: "monospace" }}>
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          </>)}

        </div>
      </div>
      </div>

      {/* ── BACK TO TOP ── */}
      {scrolled && (
        <button
          onClick={() => topRef.current?.scrollIntoView({ behavior: "smooth" })}
          style={{
            position: "fixed", right: 16, bottom: 28, zIndex: 200,
            width: 44, height: 44, borderRadius: "50%",
            background: "linear-gradient(135deg, #065f46, #059669)",
            border: "none", cursor: "pointer",
            boxShadow: "0 4px 16px rgba(5,150,105,0.45)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 20, color: "white",
            transition: "opacity 0.25s, transform 0.25s",
          }}
          title="Về đầu trang"
        >⬆</button>
      )}

      {/* ── CHARTS ── */}
      {brand !== "dantuong" && <main style={{ maxWidth: 960, margin: "0 auto", padding: "24px 16px 40px" }}>
        {CHARTS.map((chart) => {
          const chartPins = pins.filter(p => p.hit.chartId === chart.id);
          const isActive = chartPins.length > 0;
          const isFocused = focusedScan?.chartId === chart.id;
          return (
            <div
              key={chart.id}
              ref={el => { chartRefs.current[chart.id] = el; }}
              style={{ marginBottom: 28 }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <div style={{ width: 3, height: 18, borderRadius: 2, background: isActive ? "#059669" : isDark ? "#1a3a2a" : "#d1fae5" }} />
                <span style={{ fontSize: 11, fontWeight: 700, color: isActive ? "#065f46" : t.muted, textTransform: "uppercase", letterSpacing: "0.1em" }}>
                  {chart.label}
                </span>
                {isActive && mode === "scan" && (
                  <span style={{ background: "#fef3c7", border: "1px solid #fde68a", borderRadius: 8, padding: "2px 9px", fontSize: 11, fontWeight: 700, color: "#92400e" }}>
                    🟡 {chartPins.length} mã
                  </span>
                )}
                {isActive && mode !== "scan" && chartPins.map((p, i) => (
                  <span key={i} style={{
                    background: i === 0 ? "#fef3c7" : "#e0f2fe",
                    border: `1px solid ${i === 0 ? "#fde68a" : "#bae6fd"}`,
                    borderRadius: 8, padding: "2px 9px",
                    fontSize: 11, fontWeight: 700,
                    color: i === 0 ? "#92400e" : "#075985",
                    fontFamily: "monospace",
                  }}>
                    {i === 0 ? "🟡" : "🔵"} {p.hit.code}
                  </span>
                ))}
                <span style={{ flex: 1 }} />
                {unlocked && (
                  <>
                    <button
                      onClick={() => setChartLocks(prev => ({ ...prev, [chart.id]: !isChartLocked(chart.id) }))}
                      style={{
                        border: `1.5px solid ${isChartLocked(chart.id) ? "#d1d5db" : "#7c3aed"}`,
                        background: isChartLocked(chart.id) ? "transparent" : "rgba(124,58,237,0.9)",
                        color: isChartLocked(chart.id) ? t.muted : "#fff",
                        cursor: "pointer", fontSize: 10, fontWeight: 700,
                        padding: "2px 8px", borderRadius: 6,
                      }}
                    >{isChartLocked(chart.id) ? "Cho phép kéo" : "Khóa vị trí"}</button>
                    <button
                      disabled={!!calibrating[chart.id]}
                      onClick={async () => {
                        setCalibrating(prev => ({ ...prev, [chart.id]: true }));
                        await chartImageRefs.current[chart.id]?.autoCalibrate();
                        setCalibrating(prev => ({ ...prev, [chart.id]: false }));
                      }}
                      style={{
                        border: "1.5px solid #059669",
                        background: calibrating[chart.id] ? "rgba(5,150,105,0.9)" : "transparent",
                        color: calibrating[chart.id] ? "#fff" : "#059669",
                        cursor: calibrating[chart.id] ? "wait" : "pointer",
                        fontSize: 10, fontWeight: 700,
                        padding: "2px 8px", borderRadius: 6,
                        opacity: calibrating[chart.id] ? 0.7 : 1,
                      }}
                    >{calibrating[chart.id] ? "Đang quét..." : "🎯 Tự động căn chỉnh"}</button>
                    {!isChartLocked(chart.id) && (
                      <button
                        onClick={() => setChartResets(prev => ({ ...prev, [chart.id]: (prev[chart.id] || 0) + 1 }))}
                        style={{
                          border: "1.5px solid #fca5a5",
                          background: "transparent",
                          color: "#dc2626",
                          cursor: "pointer", fontSize: 10, fontWeight: 700,
                          padding: "2px 8px", borderRadius: 6,
                        }}
                      >Reset</button>
                    )}
                  </>
                )}
              </div>
              <div style={{
                borderRadius: 16, overflow: "hidden",
                boxShadow: isFocused
                  ? "0 0 0 3px #f59e0b, 0 12px 36px rgba(245,158,11,0.25)"
                  : isActive
                    ? "0 0 0 2px #059669, 0 12px 36px rgba(5,150,105,0.18)"
                    : "0 2px 12px rgba(0,0,0,0.08)",
                border: `2px solid ${isFocused ? "#f59e0b" : isActive ? "#059669" : "transparent"}`,
                transition: "all 0.35s cubic-bezier(0.4,0,0.2,1)",
                background: t.card,
              }}>
                <ChartImage ref={el => { chartImageRefs.current[chart.id] = el; }} chart={chart} pins={chartPins} focusedCode={mode === "scan" ? focusedScan?.code ?? null : null} locked={isChartLocked(chart.id)} resetSignal={chartResets[chart.id] || 0} />
              </div>
            </div>
          );
        })}
      </main>}

      {/* ── DT CHARTS ── */}
      {brand === "dantuong" && <main style={{ maxWidth: 960, margin: "0 auto", padding: "24px 16px 40px" }}>
        <div style={{ textAlign: "center", marginBottom: 16 }}>
          <span style={{ fontSize: 12, color: t.muted }}>Tổng {DANTUONG_TOTAL} mã · 75 cột</span>
        </div>
        {DT_GROUPS.filter(g => !new URLSearchParams(window.location.search).get("chart") || g.id === new URLSearchParams(window.location.search).get("chart")).map((grp, gi) => {
          const chartDtPins = dtPins.filter(p => p.hit.groupId === grp.id);
          const isActive = chartDtPins.length > 0;
          const isFocused = focusedDtScan?.groupId === grp.id;
          return (
            <div
              key={grp.id}
              id={`dt-chart-${grp.id}`}
              ref={el => { dtChartRefs.current[grp.id] = el; }}
              style={{ marginBottom: 28 }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
                <div style={{ width: 3, height: 18, borderRadius: 2, background: isActive ? "#3b82f6" : isDark ? "#1e3a5f" : "#dbeafe" }} />
                <span style={{ fontSize: 11, fontWeight: 700, color: isActive ? "#1e40af" : t.muted, textTransform: "uppercase", letterSpacing: "0.1em" }}>
                  {grp.label}
                </span>
                {isActive && mode === "scan" && (
                  <span style={{ background: "#dbeafe", border: "1px solid #93c5fd", borderRadius: 8, padding: "2px 9px", fontSize: 11, fontWeight: 700, color: "#1e40af" }}>
                    🪡 {chartDtPins.length} mã
                  </span>
                )}
                {isActive && mode !== "scan" && chartDtPins.map((p, i) => (
                  <span key={i} style={{
                    background: i === 0 ? "#dbeafe" : "#e0f2fe",
                    border: `1px solid ${i === 0 ? "#93c5fd" : "#bae6fd"}`,
                    borderRadius: 8, padding: "2px 9px",
                    fontSize: 11, fontWeight: 700,
                    color: i === 0 ? "#1e40af" : "#075985",
                    fontFamily: "monospace",
                  }}>
                    {i === 0 ? "🪡" : "🔵"} {p.hit.code}
                  </span>
                ))}
                <span style={{ flex: 1 }} />
                {unlocked && (
                  <>
                    <button
                      onClick={() => setDtChartLocks(prev => ({ ...prev, [grp.id]: !isDtChartLocked(grp.id) }))}
                      style={{
                        border: `1.5px solid ${isDtChartLocked(grp.id) ? "#d1d5db" : "#7c3aed"}`,
                        background: isDtChartLocked(grp.id) ? "transparent" : "rgba(124,58,237,0.9)",
                        color: isDtChartLocked(grp.id) ? t.muted : "#fff",
                        cursor: "pointer", fontSize: 10, fontWeight: 700,
                        padding: "2px 8px", borderRadius: 6,
                      }}
                    >{isDtChartLocked(grp.id) ? "Cho phép kéo" : "Khóa vị trí"}</button>
                    {!isDtChartLocked(grp.id) && (
                      <button
                        onClick={() => setDtChartResets(prev => ({ ...prev, [grp.id]: (prev[grp.id] || 0) + 1 }))}
                        style={{
                          border: "1.5px solid #fca5a5",
                          background: "transparent",
                          color: "#dc2626",
                          cursor: "pointer", fontSize: 10, fontWeight: 700,
                          padding: "2px 8px", borderRadius: 6,
                        }}
                      >Reset</button>
                    )}
                  </>
                )}
              </div>
              <div style={{
                borderRadius: 16, overflow: "hidden",
                boxShadow: isFocused
                  ? "0 0 0 3px #f59e0b, 0 12px 36px rgba(245,158,11,0.25)"
                  : isActive
                    ? "0 0 0 2px #3b82f6, 0 12px 36px rgba(59,130,246,0.18)"
                    : "0 2px 12px rgba(0,0,0,0.08)",
                border: `2px solid ${isFocused ? "#f59e0b" : isActive ? "#3b82f6" : "transparent"}`,
                transition: "all 0.35s cubic-bezier(0.4,0,0.2,1)",
                background: t.card,
              }}>
                <DtChartImage grp={grp} gi={gi} pins={chartDtPins} focusedCode={mode === "scan" ? focusedDtScan?.code ?? null : null} locked={isDtChartLocked(grp.id)} resetSignal={dtChartResets[grp.id] || 0} />
              </div>
            </div>
          );
        })}
      </main>}

      {/* ── FLOATING PANEL: Gingko found codes (all modes) ── */}
      {brand !== "dantuong" && pins.length > 0 && (
        <div style={{
          position: "fixed", right: 10, top: "50%", transform: "translateY(-50%)",
          width: 88, zIndex: 50,
          background: t.card,
          borderRadius: 14,
          boxShadow: "0 8px 28px rgba(0,0,0,0.18), 0 2px 8px rgba(0,0,0,0.1)",
          border: `1.5px solid ${t.border}`,
          display: "flex", flexDirection: "column",
          maxHeight: "70vh", overflow: "hidden",
        }}>
          <div style={{
            padding: "8px 6px 6px", textAlign: "center",
            borderBottom: `1px solid ${t.border}`,
            background: isDark ? "#1a3a2a" : "#f0fdf4",
            borderRadius: "12px 12px 0 0",
          }}>
            <div style={{ fontSize: 10, fontWeight: 800, color: "#059669", letterSpacing: "0.04em" }}>✅ {pins.length} MÃ</div>
            <div style={{ fontSize: 9, color: t.muted, marginTop: 1 }}>Bấm để xem</div>
          </div>
          <div style={{ overflow: "auto", padding: "6px 5px", display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
            {pins.map((p, i) => {
              const h = p.hit;
              const isSelected = focusedScan?.code === h.code;
              const slotColor = p.slotStyle.border;
              return (
                <button
                  key={`${h.code}-${i}`}
                  onClick={() => scrollToCode(h)}
                  title={`Cột ${h.col} · Hàng ${h.row + 1}`}
                  style={{
                    border: "1.5px solid",
                    borderColor: isSelected ? slotColor : "#d1d5db",
                    borderRadius: 8,
                    padding: "5px 3px",
                    fontSize: 10.5,
                    fontWeight: 700,
                    fontFamily: "monospace",
                    cursor: "pointer",
                    background: isSelected ? slotColor : (isDark ? "#374151" : "#f9fafb"),
                    color: isSelected ? "white" : t.text,
                    textAlign: "center",
                    transition: "all 0.18s",
                    width: "100%",
                    lineHeight: 1.3,
                    wordBreak: "break-all",
                  }}
                >
                  {h.code}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── FLOATING PANEL: DT found codes (all modes) ── */}
      {brand === "dantuong" && dtPins.length > 0 && (
        <div style={{
          position: "fixed", right: 10, top: "50%", transform: "translateY(-50%)",
          width: 88, zIndex: 50,
          background: t.card,
          borderRadius: 14,
          boxShadow: "0 8px 28px rgba(0,0,0,0.18), 0 2px 8px rgba(0,0,0,0.1)",
          border: `1.5px solid ${t.border}`,
          display: "flex", flexDirection: "column",
          maxHeight: "70vh", overflow: "hidden",
        }}>
          <div style={{
            padding: "8px 6px 6px", textAlign: "center",
            borderBottom: `1px solid ${t.border}`,
            background: isDark ? "#1e3a5f" : "#eff6ff",
            borderRadius: "12px 12px 0 0",
          }}>
            <div style={{ fontSize: 10, fontWeight: 800, color: "#3b82f6", letterSpacing: "0.04em" }}>✅ {dtPins.length} MÃ</div>
            <div style={{ fontSize: 9, color: t.muted, marginTop: 1 }}>Bấm để xem</div>
          </div>
          <div style={{ overflow: "auto", padding: "6px 5px", display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
            {dtPins.map((p, i) => {
              const h = p.hit;
              const isSelected = focusedDtScan?.code === h.code;
              const slotColor = p.slotStyle.border;
              return (
                <button
                  key={`${h.code}-${i}`}
                  onClick={() => scrollToDtCode(h)}
                  title={`Cột ${h.colNum} · Hàng ${h.row + 1}`}
                  style={{
                    border: "1.5px solid",
                    borderColor: isSelected ? slotColor : "#93c5fd",
                    borderRadius: 8,
                    padding: "5px 3px",
                    fontSize: 10.5,
                    fontWeight: 700,
                    fontFamily: "monospace",
                    cursor: "pointer",
                    background: isSelected ? slotColor : "#dbeafe",
                    color: isSelected ? "white" : "#1e40af",
                    textAlign: "center",
                    transition: "all 0.18s",
                    width: "100%",
                    lineHeight: 1.3,
                    wordBreak: "break-all",
                  }}
                >
                  {h.code}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <style>{`
        @keyframes pa {
          0%,100% { box-shadow: 0 0 0 2.5px #f59e0b, 0 0 10px rgba(245,158,11,0.55); }
          50%      { box-shadow: 0 0 0 4px   #f59e0b, 0 0 22px rgba(245,158,11,0.85); }
        }
        @keyframes pb {
          0%,100% { box-shadow: 0 0 0 2.5px #0ea5e9, 0 0 10px rgba(14,165,233,0.5); }
          50%      { box-shadow: 0 0 0 4px   #0ea5e9, 0 0 22px rgba(14,165,233,0.8); }
        }
        @keyframes pc {
          0%,100% { box-shadow: 0 0 0 2.5px #059669, 0 0 10px rgba(5,150,105,0.6); }
          50%      { box-shadow: 0 0 0 5px   #059669, 0 0 24px rgba(5,150,105,0.9); }
        }
        @keyframes pulse-green {
          0%,100% { box-shadow: 0 0 0 2px #059669, 0 0 8px rgba(5,150,105,0.5); }
          50%      { box-shadow: 0 0 0 4px #059669, 0 0 18px rgba(5,150,105,0.85); }
        }
        input[type="search"]::-webkit-search-cancel-button { display: none; }
        * { box-sizing: border-box; }
      `}</style>

      {/* ── FLOATING CONTACT ── */}
      <div style={{ position: "fixed", bottom: 20, left: 16, zIndex: 100, display: "flex", flexDirection: "column", gap: 10 }}>
        {/* Zalo */}
        <a href="https://zalo.me/0969896403" target="_blank" rel="noopener noreferrer"
          title="Liên hệ Zalo"
          style={{ width: 48, height: 48, borderRadius: 14, background: "transparent", display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none", transition: "transform 0.18s", filter: "drop-shadow(0 4px 10px rgba(0,104,255,0.5))" }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = "scale(1.12)"; }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
        >
          <img src="https://upload.wikimedia.org/wikipedia/commons/thumb/9/91/Icon_of_Zalo.svg/960px-Icon_of_Zalo.svg.png" alt="Zalo" style={{ width: 48, height: 48, borderRadius: 14, objectFit: "cover" }} />
        </a>
        {/* WhatsApp */}
        <a href="https://wa.me/84969896403" target="_blank" rel="noopener noreferrer"
          title="Liên hệ WhatsApp"
          style={{ width: 48, height: 48, borderRadius: "50%", background: "#25d366", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 14px rgba(37,211,102,0.45)", textDecoration: "none", transition: "transform 0.18s, box-shadow 0.18s" }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = "scale(1.12)"; (e.currentTarget as HTMLElement).style.boxShadow = "0 6px 20px rgba(37,211,102,0.6)"; }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; (e.currentTarget as HTMLElement).style.boxShadow = "0 4px 14px rgba(37,211,102,0.45)"; }}
        >
          <svg width="26" height="26" viewBox="0 0 32 32" fill="white">
            <path d="M16 2C8.268 2 2 8.268 2 16c0 2.455.663 4.756 1.816 6.733L2 30l7.463-1.787A13.94 13.94 0 0016 30c7.732 0 14-6.268 14-14S23.732 2 16 2zm0 25.5a11.45 11.45 0 01-5.845-1.604l-.42-.248-4.43 1.061 1.094-4.314-.273-.443A11.46 11.46 0 014.5 16C4.5 9.649 9.649 4.5 16 4.5S27.5 9.649 27.5 16 22.351 27.5 16 27.5zm6.29-8.61c-.345-.172-2.04-1.006-2.356-1.12-.316-.115-.547-.172-.777.172s-.892 1.12-1.093 1.35c-.2.23-.4.258-.746.086-.345-.172-1.457-.537-2.775-1.713-1.026-.915-1.718-2.044-1.92-2.389-.2-.345-.021-.531.151-.703.155-.154.345-.402.517-.603.172-.2.23-.345.345-.575.115-.23.058-.431-.029-.603-.086-.172-.777-1.872-1.064-2.561-.28-.672-.564-.58-.777-.592l-.661-.011c-.23 0-.603.086-.919.431-.316.345-1.207 1.178-1.207 2.872s1.236 3.33 1.408 3.56c.172.23 2.432 3.71 5.893 5.202.824.355 1.467.568 1.969.728.827.263 1.58.226 2.174.137.663-.1 2.04-.834 2.327-1.638.287-.804.287-1.493.2-1.638-.086-.144-.316-.23-.661-.402z"/>
          </svg>
        </a>
      </div>

      {/* ── FOOTER ── */}
      <div style={{ textAlign: "center", padding: "20px 16px 28px", color: t.muted, fontSize: 11, letterSpacing: "0.08em", fontWeight: 500 }}>
        DESIGNED by NGUYEN HUU HOANG
      </div>
    </div>
  );
}
