"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Band } from "@/components/ui/band";
import { BottomDock, CallWaiterButton, CartBar, type CallState } from "@/components/ui/bottom-dock";
import { Button } from "@/components/ui/button";
import { Chip, ChipRail } from "@/components/ui/chip";
import { Masthead } from "@/components/ui/masthead";
import { MenuItemRow } from "@/components/ui/menu-item-row";
import { OrderLine } from "@/components/ui/order-line";
import { PoweredBy } from "@/components/ui/powered-by";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { StatusTrack } from "@/components/ui/status-track";
import { fieldClass } from "@/components/ui/text-field";
import { useRealtime } from "@/components/use-realtime";
import { cn } from "@/lib/cn";
import type { VisitView } from "@/lib/live-state";
import { formatPaise } from "@/lib/money";
import { stageOf } from "@/lib/orders";
import type { FormState } from "@/lib/validation/restaurant";
import type { PlaceOrderResponse } from "@/server/actions/guest";
import type { GuestOrder } from "@/server/services/guest";
import { menuVersion, type GuestCategory, type GuestMenuPush } from "@/lib/guest-menu";
import { newest } from "@/lib/snapshot";
import { lineKey, newIdempotencyKey, useCart, type Cart } from "./cart-store";
import { GuestGoodbye } from "./guest-goodbye";
import { OrderLines } from "./order-lines";

const STAGE_LABEL = { placed: "Sent", preparing: "Being prepared", ready: "Ready", served: "Served" };
const statusLabel = (s: GuestOrder["status"]) => (s === "cancelled" ? "Cancelled" : STAGE_LABEL[stageOf(s)]);
const COMING_MS = 60_000;

type Props = {
  restaurant: { name: string; locality: string | null };
  table: string;
  guestName: string;
  menu: GuestCategory[];
  initialOrders: GuestOrder[];
  initialCallOpen: boolean;
  /** Staff already closed this visit (the guest reloaded, or the phone was asleep). */
  initialEnded: boolean;
  feedbackGiven: boolean;
  storageKey: string;
  placeOrder: (input: unknown) => Promise<PlaceOrderResponse>;
  callWaiter: () => Promise<{ ok: boolean; message?: string }>;
  sendFeedback: (input: unknown) => Promise<{ ok: boolean; message?: string }>;
  startVisit: (prev: FormState, fd: FormData) => Promise<FormState>;
};

/**
 * The guest's menu, cart, order status and waiter call: one screen, one hand. Mount with
 * `key={session id}`. When staff close the table it turns into the goodbye screen.
 */
export function GuestApp(p: Props) {
  const [cart, setCart] = useCart(p.storageKey);
  const [variants, setVariants] = useState<Record<string, string>>({});
  const [active, setActive] = useState(p.menu[0]?.id ?? "");
  const [orders, setOrders] = useState(p.initialOrders);
  const [call, setCall] = useState<CallState>(p.initialCallOpen ? "sent" : "idle");
  const [sheet, setSheet] = useState<"cart" | "orders" | null>(null);
  const [focusOrder, setFocusOrder] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ended, setEnded] = useState(p.initialEnded);
  const router = useRouter();
  const idemKey = useRef<string | null>(null);
  const rail = useRef<HTMLElement>(null);

  // The menu as the page brought it, replaced while open when staff change it (ADR-024).
  const [pushed, setPushed] = useState<{ base: GuestCategory[]; shot: GuestMenuPush } | null>(null);
  const menu = pushed && pushed.base === p.menu ? pushed.shot.data : p.menu;
  const [menuNote, setMenuNote] = useState(false);
  const items = useMemo(() => itemsOf(menu), [menu]);

  // Price the cart against the current menu; lines for items that left the menu drop out.
  const lines = useMemo(() => priceCart(cart, items), [cart, items]);
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const total = lines.reduce((n, l) => n + l.qty * l.unit, 0);

  function setQty(itemId: string, variantId: string | undefined, qty: number) {
    idemKey.current = null; // a changed cart is a new order
    setError(null);
    setCart((prev) => {
      const k = lineKey(itemId, variantId);
      const next = { ...prev };
      if (qty <= 0) delete next[k];
      else next[k] = { itemId, variantId, qty };
      return next;
    });
  }

  // Scroll-spy: the chip follows the last category to have reached the top, or the last one at the end of the page.
  useEffect(() => {
    const bands = [...document.querySelectorAll("[id^=band-]:not([id$=-title])")];
    let frame = 0;
    const read = () => {
      frame = 0;
      const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const top = atEnd ? bands.at(-1) : (bands.findLast((b) => b.getBoundingClientRect().top <= 96) ?? bands[0]);
      if (top) setActive(top.id.replace("band-", ""));
    };
    const onScroll = () => (frame ||= requestAnimationFrame(read));
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [menu]);

  // Keep the active chip visible in its rail (horizontal only).
  useEffect(() => {
    const r = rail.current;
    const chip = r?.querySelector<HTMLElement>(`[data-cat="${active}"]`);
    if (!r || !chip) return;
    const pad = 14;
    if (chip.offsetLeft < r.scrollLeft + pad) r.scrollTo({ left: chip.offsetLeft - pad, behavior: "smooth" });
    else if (chip.offsetLeft + chip.offsetWidth > r.scrollLeft + r.clientWidth - pad)
      r.scrollTo({ left: chip.offsetLeft + chip.offsetWidth - r.clientWidth + pad, behavior: "smooth" });
  }, [active]);

  // Live for the whole visit, so the phone also hears when staff close the table.
  function follow(v: VisitView) {
    if (v.ended) return setEnded(true);
    const byId = new Map(v.orders.map((o) => [o.id, o.status]));
    setOrders((prev) => prev.map((o) => ({ ...o, status: byId.get(o.id) ?? o.status })));
    setCall((c) => (v.callOpen ? "sent" : c === "sent" ? "coming" : c));
  }
  function gotMenu(next: GuestMenuPush) {
    const now = pushed && pushed.base === p.menu ? pushed.shot : undefined;
    const shot = newest(now, next);
    if (shot === now) return;
    // Something in the cart left the menu, sold out or changed price: say so, don't let it pass unseen.
    if (cartSignature(priceCart(cart, itemsOf(shot.data))) !== cartSignature(lines)) setMenuNote(true);
    setPushed({ base: p.menu, shot });
  }
  useRealtime({
    enabled: !ended,
    have: () => ({ menu: menuVersion(menu) }),
    onEvent: (name, data) => {
      if (name === "visit") follow(data as VisitView);
      else if (name === "menu") gotMenu(data as GuestMenuPush);
    },
    onDenied: () => router.refresh(), // the visit cookie ran out: the page shows the name screen
    backup: async () => {
      const res = await fetch(`/api/guest/state?menu=${encodeURIComponent(menuVersion(menu))}`, { cache: "no-store" }).catch(() => null);
      if (res?.status === 401) setEnded(true);
      else if (res?.ok) {
        const view = (await res.json()) as VisitView & { menu?: GuestMenuPush };
        follow(view);
        if (view.menu) gotMenu(view.menu);
      }
    },
  });

  useEffect(() => {
    if (call !== "coming") return;
    const id = setTimeout(() => setCall("idle"), COMING_MS);
    return () => clearTimeout(id);
  }, [call]);

  function jump(id: string) {
    setActive(id);
    document.getElementById(`band-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function callWaiter() {
    setCall("sending");
    setNotice(null);
    try {
      const r = await p.callWaiter();
      setCall((c) => (c !== "sending" ? c : r.ok ? "sent" : "idle")); // a push may have been faster
      if (!r.ok) setNotice(r.message ?? "Couldn’t call the waiter. Please try again.");
    } catch {
      setCall("idle");
      setNotice("Couldn’t reach the restaurant. Check your connection and try again.");
    }
  }

  async function send() {
    idemKey.current ??= newIdempotencyKey(); // kept across retries, so a retry can't double-order
    setSending(true);
    setError(null);
    try {
      const r = await p.placeOrder({
        lines: lines.map((l) => ({ itemId: l.itemId, variantId: l.variantId ?? null, qty: l.qty })),
        note: note.trim() || undefined,
        idempotencyKey: idemKey.current,
      });
      if (r.ok) {
        idemKey.current = null;
        setCart(() => ({}));
        setNote("");
        setOrders((prev) => [r.order, ...prev.filter((o) => o.id !== r.order.id)]);
        setFocusOrder(r.order.id);
        setSheet("orders");
      } else {
        setError(r.message);
        if (r.ended) setEnded(true);
      }
    } catch {
      setError("Couldn’t send. Check your connection and tap Send again. You won’t be charged twice.");
    } finally {
      setSending(false);
    }
  }

  const focused = orders.find((o) => o.id === focusOrder) ?? orders[0];
  const unavailable = lines.filter((l) => !l.available);

  if (ended)
    return <GuestGoodbye restaurant={p.restaurant} table={p.table} guestName={p.guestName} orders={orders} feedbackGiven={p.feedbackGiven} sendFeedback={p.sendFeedback} startVisit={p.startVisit} />;

  return (
    <div className="min-h-dvh pb-52">
      <Masthead name={p.restaurant.name} locality={p.restaurant.locality ?? undefined} table={p.table} />
      <div className="mx-[18px] mt-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[15px] text-tone-4">
          Hi <b className="text-key">{p.guestName}</b>, order whenever you’re ready.
        </p>
        {orders.length ? (
          <button type="button" onClick={() => setSheet("orders")} className="text-[15px] font-bold text-spot underline underline-offset-4">
            Your orders · {orders.length}
          </button>
        ) : null}
      </div>

      {menu.length ? (
        <>
          <div className="sticky top-0 z-10 mt-2.5 bg-stock py-1.5">
            <ChipRail ref={rail} aria-label="Menu categories">
              {menu.map((c) => (
                <Chip key={c.id} data-cat={c.id} selected={active === c.id} onClick={() => jump(c.id)}>
                  {c.name}
                </Chip>
              ))}
            </ChipRail>
          </div>
          {menu.map((c) => (
            <section key={c.id} aria-labelledby={`band-${c.id}-title`} className="mx-3.5 mt-4 scroll-mt-16">
              <Band id={`band-${c.id}`} titleId={`band-${c.id}-title`} title={c.name} meta={`${c.items.length} ${c.items.length === 1 ? "item" : "items"}`} />
              <ul>
                {c.items.map((item) => {
                  const vId = variants[item.id];
                  return (
                    <MenuItemRow
                      key={item.id}
                      item={item}
                      variantId={vId}
                      onVariantChange={(id) => setVariants((v) => ({ ...v, [item.id]: id }))}
                      quantity={cart[lineKey(item.id, item.variants.length ? vId : undefined)]?.qty ?? 0}
                      onQuantityChange={(q) => {
                        // Items with sizes need one picked; default to the first.
                        const chosen = item.variants.length ? (vId ?? item.variants[0].id) : undefined;
                        if (chosen && !vId) setVariants((v) => ({ ...v, [item.id]: chosen }));
                        setQty(item.id, chosen, q);
                      }}
                    />
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      ) : (
        <p className="mx-[18px] mt-8 text-tone-4">The menu is being set up. Please ask a staff member, or call the waiter below.</p>
      )}

      <BottomDock aside={<CallWaiterButton state={call} onCall={callWaiter} />} imprint={<PoweredBy className="pt-1" />}>
        {notice ? (
          <p role="status" className="mb-2 bg-stock text-sm font-semibold text-danger">
            {notice}
          </p>
        ) : menuNote && count > 0 ? (
          <p role="status" className="mb-2 bg-stock text-sm font-semibold">
            The menu just changed. Please check your order.
          </p>
        ) : null}
        <CartBar count={count} totalPaise={total} onOpen={() => setSheet("cart")} />
      </BottomDock>

      <Sheet open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)}>
        {sheet === "orders" && focused ? (
          <SheetContent
            title={focused.id === focusOrder && focused.status === "placed" ? "Order sent" : "Your orders"}
            description={`Order #${focused.number} · Table ${p.table}`}
            footer={
              <Button variant="outline" size="lg" className="w-full" onClick={() => setSheet(null)}>
                Back to menu
              </Button>
            }
          >
            <StatusTrack status={focused.status} className="pb-2" />
            <OrderLines lines={focused.lines} totalPaise={focused.subtotalPaise} />
            {orders.length > 1 ? (
              <div className="mt-5">
                <h3 className="text-sm font-semibold text-tone-4">Earlier at this table</h3>
                <ul className="mt-1 border-t border-tone-2">
                  {orders
                    .filter((o) => o.id !== focused.id)
                    .map((o) => (
                      <li key={o.id}>
                        <button type="button" onClick={() => setFocusOrder(o.id)} className="flex w-full items-baseline justify-between gap-3 border-b border-tone-2 py-3 text-left">
                          <span className="font-semibold">
                            #{o.number} · {statusLabel(o.status)}
                          </span>
                          <span>{formatPaise(o.subtotalPaise)}</span>
                        </button>
                      </li>
                    ))}
                </ul>
              </div>
            ) : null}
          </SheetContent>
        ) : (
          <SheetContent
            title="Your order"
            description={`Table ${p.table} · Change anything before you send`}
            footer={
              <div className="grid gap-2">
                {error ? (
                  <p role="alert" className="text-sm font-semibold text-danger">
                    {error}
                  </p>
                ) : null}
                <Button variant="spot" size="lg" className="w-full" onClick={send} loading={sending} disabled={count === 0 || unavailable.length > 0}>
                  {sending ? "Sending…" : `Send order · ${formatPaise(total)}`}
                </Button>
              </div>
            }
          >
            {count === 0 ? (
              <p className="py-6 text-tone-4">Nothing in your order yet. Tap Add next to anything on the menu.</p>
            ) : (
              <>
                <ul>
                  {lines.map((l) => (
                    <OrderLine
                      key={lineKey(l.itemId, l.variantId)}
                      name={l.available ? l.name : `${l.name} (sold out)`}
                      variant={l.variant}
                      unitPaise={l.unit}
                      quantity={l.qty}
                      onQuantityChange={(q) => setQty(l.itemId, l.variantId, q)}
                    />
                  ))}
                  <li className="flex items-baseline justify-between pt-3">
                    <span className="font-display-tight text-xl">Total</span>
                    <span className="font-display-tight text-xl">{formatPaise(total)}</span>
                  </li>
                </ul>
                <label className="mt-4 grid gap-1.5 pb-2">
                  <span className="text-sm font-semibold">Note for the kitchen (optional)</span>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={200}
                    placeholder="e.g. less spicy, no onion"
                    enterKeyHint="done"
                    className={cn(fieldClass, "h-11")}
                  />
                </label>
              </>
            )}
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}

const itemsOf = (menu: GuestCategory[]) => new Map(menu.flatMap((c) => c.items).map((i) => [i.id, i]));
function priceCart(cart: Cart, items: Map<string, GuestCategory["items"][number]>) {
  return Object.values(cart).flatMap((l) => {
    const item = items.get(l.itemId);
    if (!item) return [];
    const v = item.variants.find((x) => x.id === l.variantId);
    if (item.variants.length && !v) return [];
    return [{ ...l, name: item.name, variant: v?.name, unit: v?.pricePaise ?? item.pricePaise, available: item.available }];
  });
}
const cartSignature = (lines: ReturnType<typeof priceCart>) => lines.map((l) => `${l.itemId}.${l.variantId ?? ""}.${l.unit}.${l.available}`).join();
