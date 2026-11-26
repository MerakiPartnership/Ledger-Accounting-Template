"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db/client";
import { assertEntityCreator } from "@/lib/ledger/access";

const { bkLedgerEntities } = schema;

export async function createEntity(formData: FormData) {
  // AUTHORITATIVE guard: only the owner may create entities, verified against
  // the server-side session email — never client input. Admin/all-entity
  // access does not qualify. (The page guard is just UX; this is the check.)
  await assertEntityCreator();

  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Entity name is required");

  const legalName = String(formData.get("legalName") ?? "").trim() || name;
  const taxType = String(formData.get("taxType") ?? "partnership").trim();
  const valuationMethod = String(formData.get("valuationMethod") ?? "income").trim();

  // Partners: submitted as partner_name_0, partner_pct_0, partner_name_1, ...
  const owners: { name: string; pct: number }[] = [];
  for (let i = 0; ; i++) {
    const pName = String(formData.get(`partner_name_${i}`) ?? "").trim();
    const pPct = parseFloat(String(formData.get(`partner_pct_${i}`) ?? ""));
    if (!pName) break;
    if (pName && Number.isFinite(pPct) && pPct > 0) owners.push({ name: pName, pct: pPct });
  }

  // Use a synthetic wave-style realm id — no QBO connection.
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const realmId = `user:${slug}-${Date.now()}`;

  const [entity] = await db
    .insert(bkLedgerEntities)
    .values({
      realmId,
      name,
      legalName,
      taxType,
      valuationMethod: valuationMethod as "income" | "market" | "none",
      owners: owners.length ? owners : null,
    })
    .returning({ id: bkLedgerEntities.id });

  redirect(`/ledger/${entity.id}`);
}

export async function deleteEntity(formData: FormData) {
  await assertEntityCreator();

  const entityId = String(formData.get("entityId") ?? "").trim();
  if (!entityId) throw new Error("Entity ID is required");

  // Verify entity exists and is a valid UUID (guards the raw SQL below)
  const [entity] = await db
    .select({ id: bkLedgerEntities.id })
    .from(bkLedgerEntities)
    .where(eq(bkLedgerEntities.id, entityId))
    .limit(1);
  if (!entity) throw new Error("Entity not found");

  // Delete child rows that reference the entity, in dependency order.
  // Each statement is tried individually — catch skips tables that don't
  // exist in this deployment. The entity ID is a verified UUID from the
  // DB query above.
  const eid = entity.id;

  const tryDel = async (statement: ReturnType<typeof sql>) => {
    try { await db.execute(statement); } catch { /* table may not exist */ }
  };

  await tryDel(sql`DELETE FROM bk_review_holds WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_categorization_events WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_rule_audit WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_rules WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_journal_edits WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_utility_readings WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_utility_groups WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_documents WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_valuation_components WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_loans WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_audit_log WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_entity_access WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_plaid_transactions WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_plaid_accounts WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_plaid_items WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_reconciliation_lines WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_reconciliations WHERE entity_id = ${eid}`);

  // Journal lines reference entries (not entity directly)
  await tryDel(sql`DELETE FROM bk_journal_lines WHERE entry_id IN (SELECT id FROM bk_journal_entries WHERE entity_id = ${eid})`);
  await tryDel(sql`DELETE FROM bk_journal_entries WHERE entity_id = ${eid}`);
  await tryDel(sql`DELETE FROM bk_accounts WHERE entity_id = ${eid}`);

  // Finally the entity itself
  await db.execute(sql`DELETE FROM bk_ledger_entities WHERE id = ${eid}`);

  revalidatePath("/ledger");
  redirect("/ledger");
}
