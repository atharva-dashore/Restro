import { LabelFrame } from "./label-frame";

/** A whole page with one message, e.g. "page not found". Works without any tenant. */
export function MessagePage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-md content-center px-5 py-10">
      <LabelFrame innerClassName="grid justify-items-start gap-4 px-5 py-6 sm:px-7">
        <h1 className="font-display-tight text-[2rem]">{title}</h1>
        {children}
      </LabelFrame>
    </main>
  );
}
