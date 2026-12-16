"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/text-field";
import { cn } from "@/lib/cn";

const WORDS = ["", "Poor", "Okay", "Good", "Very good", "Excellent"];

/** One rating per visit, optional comment. Asked once, on the goodbye screen. */
export function FeedbackForm({ given, send }: { given: boolean; send: (input: unknown) => Promise<{ ok: boolean; message?: string }> }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">(given ? "done" : "idle");
  const [error, setError] = useState<string | null>(null);

  if (state === "done") {
    return (
      <p role="status" className="bg-spot-wash px-4 py-4 font-semibold">
        Thanks for your feedback.
      </p>
    );
  }

  async function submit() {
    setState("sending");
    setError(null);
    try {
      const r = await send({ rating, comment: comment.trim() || undefined });
      if (r.ok) return setState("done");
      setError(r.message ?? "Couldn’t send. Please try again.");
    } catch {
      setError("Couldn’t send. Check your connection and try again.");
    }
    setState("idle");
  }

  return (
    <fieldset className="grid gap-3 bg-spot-wash px-4 pt-4 pb-4">
      <legend className="sr-only">Rate your visit</legend>
      <p className="font-display-tight text-xl" aria-hidden>
        How was everything?
      </p>
      <div role="radiogroup" aria-label="Rating" className="-ml-2 flex flex-wrap items-center">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} of 5, ${WORDS[n]}`}
            onClick={() => setRating(n)}
            className="grid size-12 place-items-center rounded-full transition-transform duration-150 ease-out active:scale-[0.92]"
          >
            <Star className={cn("size-8", n <= rating ? "fill-spot text-spot" : "text-tone-4")} strokeWidth={1.75} aria-hidden />
          </button>
        ))}
        <span className="ml-2 text-sm font-semibold text-tone-4" aria-hidden>
          {WORDS[rating]}
        </span>
      </div>
      {rating ? (
        <>
          <input
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={500}
            aria-label="Anything to add? (optional)"
            placeholder="Anything to add? (optional)"
            className={cn(fieldClass, "h-11")}
          />
          {error ? (
            <p role="alert" className="text-sm font-semibold text-danger">
              {error}
            </p>
          ) : null}
          <Button variant="spot" onClick={submit} loading={state === "sending"}>
            Send feedback
          </Button>
        </>
      ) : null}
    </fieldset>
  );
}
