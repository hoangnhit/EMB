import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const chartOffsetsTable = pgTable("chart_offsets", {
  id: serial("id").primaryKey(),
  chartId: text("chart_id").notNull().unique(),
  offsets: text("offsets").notNull().default("{}"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type ChartOffset = typeof chartOffsetsTable.$inferSelect;
