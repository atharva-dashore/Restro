"use client";

import { Button } from "@/components/ui/button";
import { MessagePage } from "@/components/ui/message-page";

/** Shown instead of a page that failed. Details stay in the server log. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <MessagePage title="Something went wrong">
      <p className="text-tone-4">Nothing you already sent is lost. Please try again.</p>
      <Button variant="spot" size="lg" onClick={() => retry()}>
        Try again
      </Button>
    </MessagePage>
  );
}
