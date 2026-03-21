import { Router } from "express";
import { db, chartOffsetsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();
const VALID_CHART_IDS = [
  "ae", "fj", "ko", "pt", "uy",
  "dt01", "dt02", "dt03", "dt04", "dt05",
  "dt06", "dt07", "dt08", "dt09", "dt10",
  "dt11", "dt12", "dt13", "dt14", "dt15",
];
const ADMIN_PASSWORD = "gingko2025";

function checkAuth(req: any, res: any): boolean {
  const pw = req.headers["x-admin-password"] || req.body?.password;
  if (pw !== ADMIN_PASSWORD) {
    res.status(403).json({ error: "Unauthorized" });
    return false;
  }
  return true;
}

router.get("/chart-offsets", async (_req, res) => {
  try {
    const rows = await db.select().from(chartOffsetsTable);
    const result: Record<string, Record<string, { dx: number; dy: number }>> = {};
    for (const row of rows) {
      try {
        result[row.chartId] = JSON.parse(row.offsets);
      } catch {
        result[row.chartId] = {};
      }
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch chart offsets" });
  }
});

router.put("/chart-offsets/:chartId", async (req, res) => {
  if (!checkAuth(req, res)) return;
  const { chartId } = req.params;
  if (!VALID_CHART_IDS.includes(chartId)) {
    res.status(400).json({ error: "Invalid chart ID" });
    return;
  }
  const { offsets } = req.body;
  if (!offsets || typeof offsets !== "object") {
    res.status(400).json({ error: "offsets object is required" });
    return;
  }
  try {
    const offsetsJson = JSON.stringify(offsets);
    const existing = await db.select().from(chartOffsetsTable).where(eq(chartOffsetsTable.chartId, chartId));
    if (existing.length > 0) {
      await db.update(chartOffsetsTable)
        .set({ offsets: offsetsJson, updatedAt: new Date() })
        .where(eq(chartOffsetsTable.chartId, chartId));
    } else {
      await db.insert(chartOffsetsTable).values({ chartId, offsets: offsetsJson });
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to save chart offsets" });
  }
});

router.delete("/chart-offsets/:chartId", async (req, res) => {
  if (!checkAuth(req, res)) return;
  const { chartId } = req.params;
  if (!VALID_CHART_IDS.includes(chartId)) {
    res.status(400).json({ error: "Invalid chart ID" });
    return;
  }
  try {
    await db.delete(chartOffsetsTable).where(eq(chartOffsetsTable.chartId, chartId));
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete chart offsets" });
  }
});

export default router;
