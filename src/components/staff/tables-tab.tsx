"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Printer, RefreshCw } from "lucide-react";
import QRCode from "qrcode";
import { buttonVariants } from "@/components/ui/button";
import { can } from "@/lib/permissions";
import { QR_OPTIONS, tableUrl } from "@/lib/table-url";
import * as act from "@/server/actions/tables";
import { ConfirmDelete, SwitchAction } from "./controls";
import { useSection, useStaff } from "./staff-live";
import { TabSkeleton } from "./tab-skeleton";
import { AddTablesForm, TableLabel } from "./table-forms";

/** QR codes drawn here, so a renamed table doesn't send every code again. Kept per token. */
function useQrCodes(site: string, slug: string, tokens: string[]) {
  const [svgs, setSvgs] = useState<Record<string, string>>({});
  const key = tokens.join();
  useEffect(() => {
    let current = true;
    const missing = key.split(",").filter((t) => t && !(t in svgs));
    if (!missing.length) return;
    Promise.all(missing.map(async (t) => [t, await QRCode.toString(tableUrl(site, slug, t), QR_OPTIONS)] as const)).then(
      (made) => current && setSvgs((s) => ({ ...s, ...Object.fromEntries(made) })),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [site, slug, key, svgs]);
  return svgs;
}

/** The Tables tab, from the dashboard's live copy. */
export function TablesTab() {
  const { slug, role, base, site } = useStaff();
  const rows = useSection("tables");
  const edit = can(role, "tables.edit");
  const qrs = useQrCodes(site, slug, rows.map((t) => t.qrToken));
  const active = rows.filter((t) => t.isActive).length;
  const [problem, setProblem] = useState<string | null>(null);
  const run = (save: () => Promise<void>) => async () => {
    try {
      await save();
      setProblem(null);
    } catch {
      setProblem("That didn’t save. Check the connection and try again.");
    }
  };

  return (
    <>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display-tight text-[2.25rem]">Tables</h1>
          <p className="mt-1 text-tone-4">{rows.length ? `${active} of ${rows.length} taking orders. Each table has its own QR code.` : "Add your tables, then print a QR code for each."}</p>
        </div>
        {active ? (
          <Link href={`${base}/tables/print`} className={buttonVariants({ variant: "spot" })}>
            <Printer aria-hidden />
            Print QR codes
          </Link>
        ) : null}
      </header>
      {problem ? (
        <p role="alert" className="mb-6 border-[1.5px] border-danger px-4 py-3 font-semibold text-danger">
          {problem}
        </p>
      ) : null}

      {rows.length ? (
        <ul className="border-t border-tone-2">
          {rows.map((t) => (
            <li key={t.id} className="grid grid-cols-[56px_minmax(0,1fr)] items-center gap-x-4 gap-y-2 border-b border-tone-2 py-3 sm:grid-cols-[56px_minmax(0,1fr)_auto]">
              <span className="size-14 bg-white [&_svg]:size-full" aria-label={`QR code for ${t.label}`} role="img" dangerouslySetInnerHTML={{ __html: qrs[t.qrToken] ?? "" }} />
              <TableLabel label={t.label} seats={t.seats} canEdit={edit} action={act.updateTableAction.bind(null, slug, t.id)} />
              {edit ? (
                <div className="col-span-2 flex flex-wrap items-center gap-1 sm:col-span-1">
                  <SwitchAction action={run(() => act.setTableActiveAction(slug, t.id, !t.isActive))} checked={t.isActive} label={`${t.label} taking orders`} onText="Taking orders" offText="Paused" />
                  <ConfirmRotate action={run(() => act.rotateTableTokenAction(slug, t.id))} label={t.label} />
                  {t.hasOrders ? null : (
                    <ConfirmDelete action={run(() => act.deleteTableAction(slug, t.id))} what={t.label} detail={`Delete ${t.label}? Its printed QR stops working.`} />
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {edit && rows.some((t) => t.hasOrders) ? (
        <p className="mt-3 text-sm text-tone-4">A table with past orders can’t be deleted, so old bills stay correct. Pause it instead.</p>
      ) : null}

      {edit ? (
        <div className="mt-6 border-t-2 border-key pt-5">
          <AddTablesForm action={act.addTablesAction.bind(null, slug)} />
        </div>
      ) : null}
    </>
  );
}

/** "New QR code" with the same two-step confirm as delete: the old sticker stops working. */
function ConfirmRotate({ action, label }: { action: () => Promise<void>; label: string }) {
  return (
    <details className="group relative">
      <summary className="flex h-10 cursor-pointer list-none items-center gap-1.5 rounded-full px-3 text-sm font-semibold hover:bg-tone-1 [&::-webkit-details-marker]:hidden">
        <RefreshCw className="size-4" aria-hidden />
        New QR
      </summary>
      <form action={action} className="absolute right-0 z-10 mt-1 grid w-64 gap-2 border-[1.5px] border-key bg-stock p-3 shadow-[0_8px_24px_-12px_rgb(26_25_22/0.4)]">
        <p className="text-sm">The printed QR for {label} will stop working. Use this if a sticker is lost or misused.</p>
        <button type="submit" className={buttonVariants({ variant: "ink", size: "sm" })}>
          Make a new QR
        </button>
      </form>
    </details>
  );
}

export const TablesSkeleton = () => <TabSkeleton title="Tables" />;
