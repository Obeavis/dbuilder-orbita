import type { LucideIcon } from "lucide-react";

export function IconTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-lilac text-violet">
      <Icon className="size-5" />
    </span>
  );
}
