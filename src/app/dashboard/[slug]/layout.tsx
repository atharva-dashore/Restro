import { Suspense } from "react";
import { StaffShell, StaffShellFallback } from "@/components/staff/staff-shell";

async function Shell({ params, children }: { params: Promise<{ slug: string }>; children: React.ReactNode }) {
  const { slug } = await params;
  return <StaffShell slug={slug}>{children}</StaffShell>;
}

export default function Layout({ params, children }: LayoutProps<"/dashboard/[slug]">) {
  return (
    <Suspense fallback={<StaffShellFallback />}>
      <Shell params={params}>{children}</Shell>
    </Suspense>
  );
}
