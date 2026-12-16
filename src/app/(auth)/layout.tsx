import Link from "next/link";
import { LabelFrame } from "@/components/ui/label-frame";

/** Owner/staff sign-in surfaces. This is Restro's own product, so Restro's name leads here. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-md content-center gap-6 px-5 py-10">
      <Link href="/" className="font-display-tight self-start text-3xl">
        Restro
      </Link>
      <LabelFrame innerClassName="px-5 py-6 sm:px-7">{children}</LabelFrame>
    </main>
  );
}
