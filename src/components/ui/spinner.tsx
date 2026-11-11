import { cn } from "cn";
import { RiLoaderLine } from "@remixicon/react";

function Spinner({
  className,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  children: _children,
  ...props
}: React.ComponentProps<"svg">) {
  return (
    <RiLoaderLine
      data-slot="spinner"
      role="status"
      aria-label="Loading"
      className={cn("size-4 animate-spin", className)}
      {...props}
    />
  );
}

export { Spinner };
