import { config } from "dotenv";
import { Pool } from "pg";
import { advisorSchema } from "../src/lib/advisor-schema";

config({ path: [".env.local", ".env"], quiet: true });

const targetPlans = [
  "S/STT/2",
  "S/KTN/4",
  "S/HSK/4",
  "S/FSS/28",
  "S/FSSE/2",
  "S/FLN/5",
  "S/NE-KTS/22",
];

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set.");

  process.env.ADVISOR_PROVIDER = "local";

  const [{ generateAdvisor }, { buildSpatialContext }] = await Promise.all([
    import("../src/lib/advisor"),
    import("../src/lib/spatial"),
  ]);

  const pool = new Pool({ connectionString });

  try {
    const zones = await pool.query<{
      id: number;
      zone_code: string;
      zone_category: string;
      audit_group: string;
    }>(
      `(SELECT id, zone_code, zone_category, 'AGR' AS audit_group
        FROM ozp_zones
        WHERE plan_no = ANY($1::text[]) AND zone_code LIKE 'AGR%'
        ORDER BY id LIMIT 2)
       UNION ALL
       (SELECT id, zone_code, zone_category, 'GB' AS audit_group
        FROM ozp_zones
        WHERE plan_no = ANY($1::text[]) AND zone_code LIKE 'GB%'
        ORDER BY id LIMIT 3)
       UNION ALL
       (SELECT id, zone_code, zone_category, 'I' AS audit_group
        FROM ozp_zones
        WHERE plan_no = ANY($1::text[]) AND zone_code = 'I'
        ORDER BY id LIMIT 3)
       UNION ALL
       (SELECT id, zone_code, zone_category, 'OU' AS audit_group
        FROM ozp_zones
        WHERE plan_no = ANY($1::text[]) AND zone_code LIKE 'OU%'
        ORDER BY id LIMIT 3)
       UNION ALL
       (SELECT id, zone_code, zone_category, 'R(A)' AS audit_group
        FROM ozp_zones
        WHERE plan_no = ANY($1::text[]) AND zone_code LIKE 'R(A)%'
        ORDER BY id LIMIT 3)
       UNION ALL
       (SELECT id, zone_code, zone_category, 'U' AS audit_group
        FROM ozp_zones
        WHERE plan_no = ANY($1::text[]) AND zone_code = 'U'
        ORDER BY id LIMIT 1)
       ORDER BY audit_group, id;`,
      [targetPlans],
    );

    if (zones.rowCount !== 15) {
      throw new Error(`Expected 15 audit parcels, found ${zones.rowCount}.`);
    }

    let checked = 0;

    for (const zone of zones.rows) {
      const context = await buildSpatialContext(zone.id);
      if (!context) throw new Error(`Missing spatial context for zone ${zone.id}.`);

      const response = await generateAdvisor(
        context,
        "Audit question: what fits here?",
      );
      const parsed = advisorSchema.safeParse(response.advisor);

      if (!parsed.success) {
        throw new Error(`Invalid advisor schema for zone ${zone.id}.`);
      }

      const column1 = context.statutoryNotes.column1AlwaysPermitted.map(normalize);
      const column2 = context.statutoryNotes.column2RequiresPermission.map(normalize);

      for (const [label, mix] of [
        ["1 km", context.buffer1kmLandUsePct],
        ["2 km", context.buffer2kmLandUsePct],
      ] as const) {
        const sum = Object.values(mix).reduce((total, value) => total + value, 0);
        if (Math.abs(sum - 100) > 0.05) {
          throw new Error(
            `${label} land-use mix for ${zone.zone_code} sums to ${sum}%, not 100%.`,
          );
        }
      }

      for (const use of parsed.data.recommended_uses) {
        const name = normalize(use.use_name);

        if (use.fit_score < 0 || use.fit_score > 100) {
          throw new Error(`Invalid fit score for ${use.use_name}.`);
        }

        if (use.statutory_pathway === "Column 1 Permitted") {
          if (!column1.some((entry) => entry.includes(name))) {
            throw new Error(
              `Invented Column 1 permission for ${use.use_name} on ${zone.zone_code}.`,
            );
          }
        }

        if (use.statutory_pathway === "Section 16 Permission") {
          if (!column2.some((entry) => entry.includes(name))) {
            throw new Error(
              `Invented Section 16 permission for ${use.use_name} on ${zone.zone_code}.`,
            );
          }
        }

        if (
          use.statutory_pathway === "Not loaded" &&
          (column1.length > 0 || column2.length > 0)
        ) {
          throw new Error(
            `Claimed missing rules for ${zone.zone_code} despite loaded lists.`,
          );
        }
      }

      checked += 1;
      console.log(
        `${checked.toString().padStart(2, "0")}. ${zone.zone_code.padEnd(8)} ${zone.audit_group.padEnd(6)} ${zone.zone_category.padEnd(13)} ${response.provider} · ${parsed.data.recommended_uses
          .map((use) => use.statutory_pathway)
          .join(" / ")}`,
      );
    }

    console.log(`Advisor audit passed for ${checked} parcels.`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
