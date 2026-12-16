import type { Metadata } from "next";
import { Suspense } from "react";
import { systemDb } from "@/db/client";
import { LabelFrame } from "@/components/ui/label-frame";
import { TenantScope } from "@/components/ui/tenant-scope";
import { PrintButton } from "@/components/staff/table-forms";
import { typographic } from "@/lib/text";
import { qrSvg, tableUrl } from "@/server/qr";
import { listTables } from "@/server/services/tables";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "Print QR codes" };

/**
 * Printable QR sheet: 6 cards per A4 page, each in the restaurant's own name and
 * colour. "Save as PDF" in the print dialog makes the PDF (no PDF library).
 */
async function Sheet({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { restaurant } = await requireStaff(slug);
  const rows = (await listTables(systemDb, restaurant.id)).filter((t) => t.isActive);
  const cards = await Promise.all(rows.map(async (t) => ({ ...t, svg: await qrSvg(tableUrl(restaurant.slug, t.qrToken)) })));
  const name = typographic(restaurant.name);

  return (
    <TenantScope accent={restaurant.accentColor}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="font-display-tight text-[2.25rem]">QR codes</h1>
          <p className="mt-1 text-tone-4">{cards.length} tables · 6 per A4 page. Laminate them or use sticker paper.</p>
        </div>
        <PrintButton />
      </div>
      <div className="grid grid-cols-2 gap-4 print:gap-[6mm] sm:grid-cols-3 print:grid-cols-2">
        {cards.map((c) => (
          <LabelFrame key={c.id} className="break-inside-avoid bg-stock print:h-[85mm]" innerClassName="flex h-full flex-col items-center gap-2 px-4 py-4 text-center">
            <p className="font-display-tight text-xl leading-tight text-balance">{name}</p>
            <span className="block w-full max-w-[44mm] bg-white [&_svg]:block [&_svg]:size-full" role="img" aria-label={`QR code for table ${c.label}`} dangerouslySetInnerHTML={{ __html: c.svg }} />
            <p className="font-display-tight text-[2rem] text-spot">Table {c.label}</p>
            <p className="text-sm font-semibold">Scan to see the menu, order and call a waiter</p>
          </LabelFrame>
        ))}
      </div>
    </TenantScope>
  );
}

export default function Page({ params }: PageProps<"/dashboard/[slug]/tables/print">) {
  return (
    <Suspense fallback={<p className="text-tone-4">Preparing QR codes…</p>}>
      <Sheet params={params} />
    </Suspense>
  );
}
