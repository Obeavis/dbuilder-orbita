import { ChevronDown, User } from "lucide-react";
import Image from "next/image";
import { useTransition } from "react";

import { switchUser } from "@/app/actions";
// Marca da DB Server, usada apenas nesta avaliação.
import logo from "@/components/db-logo.png";

export type PublicUser = { id: string; name: string; team: string };

export function Header({ userId, users }: { userId: string; users: PublicUser[] }) {
  const [pending, startTransition] = useTransition();

  return (
    <header className="flex w-full flex-wrap items-center gap-x-6 gap-y-1 bg-navy px-4 py-1.5 text-white sm:h-14 sm:px-8 lg:px-12">
      <p className="flex items-center gap-3">
        <Image src={logo} alt="DB" unoptimized className="h-7 w-auto" />
        <span aria-hidden className="h-6 w-px bg-white/30" />
        <span className="font-display text-xl font-semibold">Órbita</span>
        <span className="rounded-full bg-violet px-3 py-0.5 text-sm font-semibold">Office</span>
      </p>
      <label className="ml-auto flex w-full items-center gap-2 text-sm sm:w-auto">
        <User aria-hidden className="size-5" />
        <span className="sr-only">Entrar como</span>
        <span className="relative min-w-0 flex-1">
          <select
            value={userId}
            disabled={pending}
            onChange={(event) => {
              const id = event.target.value;
              startTransition(() => switchUser(id));
            }}
            className="min-h-11 w-full cursor-pointer appearance-none rounded-lg bg-transparent pr-9 pl-2 hover:bg-white/10"
          >
            {users.map((user) => (
              <option key={user.id} value={user.id} className="text-navy">
                {user.name} · {user.team}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2" />
        </span>
      </label>
    </header>
  );
}
