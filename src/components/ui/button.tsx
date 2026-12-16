import { Slot } from "radix-ui";
import { LoaderCircle } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

export const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 rounded-full font-bold leading-none whitespace-nowrap",
    "transition-[transform,background-color,color,border-color] duration-150 ease-out active:scale-[0.97]",
    "disabled:pointer-events-none disabled:opacity-45 aria-busy:pointer-events-none [&_svg]:size-[1.1em] [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        /** Primary action: the spot ink. */
        spot: "bg-spot text-stock hover:bg-spot-ink active:bg-spot-ink",
        /** Strong neutral: key ink. */
        ink: "bg-key text-stock hover:bg-key/85",
        /** Default secondary: outlined in key on stock. */
        outline: "border-[1.5px] border-key bg-stock text-key hover:bg-tone-1 active:bg-tone-1",
        ghost: "text-key hover:bg-tone-1 active:bg-tone-1",
        danger: "border-[1.5px] border-danger bg-stock text-danger hover:bg-danger/5",
      },
      size: {
        sm: "h-9 px-4 text-sm",
        md: "h-11 px-5 text-[15px]",
        lg: "h-13 px-6 text-base",
        icon: "size-11",
      },
    },
    defaultVariants: { variant: "outline", size: "md" },
  },
);

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** Work in progress: full ink, spinner, ignores taps. Not the same as disabled. */
    loading?: boolean;
  };

export function Button({ className, variant, size, asChild, loading, type, children, onClick, ...props }: ButtonProps) {
  if (asChild) {
    return <Slot.Root className={cn(buttonVariants({ variant, size }), className)} {...props}>{children}</Slot.Root>;
  }
  return (
    <button
      type={type ?? "button"}
      aria-busy={loading || undefined}
      onClick={loading ? undefined : onClick}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    >
      {loading ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}
