import { LabelFrame } from "@/components/ui/label-frame";

export default function Home() {
  return (
    <main className="grid min-h-dvh place-items-center px-5">
      <LabelFrame innerClassName="px-6 py-5 text-center">
        <h1 className="font-display-tight text-5xl">Restro</h1>
        <p className="mt-2 text-tone-4">Scan the QR code on your table to see the menu.</p>
      </LabelFrame>
    </main>
  );
}
