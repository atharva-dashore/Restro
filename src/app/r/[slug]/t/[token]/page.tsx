import type { Metadata } from "next";
import { Suspense } from "react";
import { systemDb } from "@/db/client";
import { GuestApp } from "@/components/guest/guest-app";
import { GuestWelcome } from "@/components/guest/guest-welcome";
import { Masthead } from "@/components/ui/masthead";
import { PoweredBy } from "@/components/ui/powered-by";
import { TenantScope } from "@/components/ui/tenant-scope";
import { callWaiterAction, feedbackAction, placeOrderAction, startVisitAction } from "@/server/actions/guest";
import { guestAt, guestMenu, tableByToken } from "@/server/guest-context";
import { getGuestState } from "@/server/services/guest";

export const metadata: Metadata = { title: "Menu", robots: { index: false, follow: false } };

/**
 * The page a table's QR code opens. Everything on it (name, colour, menu,
 * table) comes from the restaurant the token belongs to.
 */
async function GuestPage({ params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params;
  const ctx = await tableByToken(token);
  if (!ctx || ctx.restaurant.slug !== slug) {
    return <Problem title="This QR code isn’t working" detail="It may have been replaced. Please ask a staff member for help." />;
  }
  const { restaurant, table } = ctx;
  if (!restaurant.active || !table.active) {
    return (
      <TenantScope accent={restaurant.accentColor}>
        <Masthead name={restaurant.name} locality={restaurant.locality ?? undefined} table={table.label} />
        <Problem title="Not taking orders right now" detail="Please ask a staff member to take your order." />
      </TenantScope>
    );
  }

  const guest = await guestAt(ctx);
  const [state, menu] = await Promise.all([guest ? getGuestState(systemDb, guest) : null, guestMenu(restaurant.id)]);
  const profile = { name: restaurant.name, locality: restaurant.locality };

  return (
    <TenantScope accent={restaurant.accentColor}>
      {guest && state ? (
        <GuestApp
          key={guest.sessionId}
          restaurant={profile}
          table={table.label}
          guestName={state.name}
          menu={menu}
          initialOrders={state.orders}
          initialCallOpen={state.callOpen}
          initialEnded={state.ended}
          feedbackGiven={state.feedbackGiven}
          storageKey={`restro:cart:${guest.sessionId}`}
          placeOrder={placeOrderAction.bind(null, slug, token)}
          callWaiter={callWaiterAction.bind(null, slug, token)}
          sendFeedback={feedbackAction.bind(null, slug, token)}
          startVisit={startVisitAction.bind(null, slug, token)}
        />
      ) : (
        <GuestWelcome restaurant={profile} table={table.label} action={startVisitAction.bind(null, slug, token)} />
      )}
    </TenantScope>
  );
}

function Problem({ title, detail }: { title: string; detail: string }) {
  return (
    <main className="mx-[18px] mt-10 grid gap-2">
      <h2 className="font-display-tight text-[1.75rem]">{title}</h2>
      <p className="text-tone-4">{detail}</p>
      <PoweredBy className="mt-10" />
    </main>
  );
}

export default function Page({ params }: PageProps<"/r/[slug]/t/[token]">) {
  return (
    <Suspense fallback={<p className="mx-[18px] mt-10 text-tone-4">Opening the menu…</p>}>
      <GuestPage params={params} />
    </Suspense>
  );
}
