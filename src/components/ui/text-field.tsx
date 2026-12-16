import { useId } from "react";
import { cn } from "@/lib/cn";

/** Shared input skin: square key frame, spot focus, danger when invalid. 16px+ text so iOS never zooms. */
export const fieldClass = cn(
  "w-full rounded-none border-[1.5px] border-key bg-stock px-3.5 text-[17px] font-medium placeholder:text-tone-4",
  "transition-[border-color,box-shadow] duration-150 focus-visible:border-spot focus-visible:shadow-[inset_0_0_0_1px_var(--spot)] focus-visible:outline-none",
  "aria-invalid:border-danger aria-invalid:shadow-[inset_0_0_0_1px_var(--danger)] disabled:bg-tone-1 disabled:text-tone-4",
);

type FieldChrome = { label: string; hint?: string; error?: string; className?: string };

function Field({
  id,
  label,
  hint,
  error,
  className,
  children,
}: FieldChrome & { id: string; children: (aria: { "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode }) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children({ "aria-invalid": error ? true : undefined, "aria-describedby": describedBy })}
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-[13px] text-tone-4">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-[13px] font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Labelled single-line input with hint and error wiring. */
export function TextField({ label, hint, error, className, id, ...props }: React.ComponentProps<"input"> & FieldChrome) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <Field id={inputId} label={label} hint={hint} error={error} className={className}>
      {(aria) => <input id={inputId} className={cn(fieldClass, "h-12")} {...aria} {...props} />}
    </Field>
  );
}

/** Labelled multi-line input (addresses, descriptions). */
export function TextAreaField({ label, hint, error, className, id, ...props }: React.ComponentProps<"textarea"> & FieldChrome) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <Field id={inputId} label={label} hint={hint} error={error} className={className}>
      {(aria) => <textarea id={inputId} rows={3} className={cn(fieldClass, "min-h-24 py-2.5 leading-snug")} {...aria} {...props} />}
    </Field>
  );
}

/** Labelled native select (keeps the phone's own picker), skinned like the inputs. */
export function SelectField({ label, hint, error, className, id, children, ...props }: React.ComponentProps<"select"> & FieldChrome) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <Field id={inputId} label={label} hint={hint} error={error} className={className}>
      {(aria) => (
        <select
          id={inputId}
          className={cn(
            fieldClass,
            "select-arrow h-12 pr-10",
          )}
          {...aria}
          {...props}
        >
          {children}
        </select>
      )}
    </Field>
  );
}
