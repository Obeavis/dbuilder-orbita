"use server";

import { cookies } from "next/headers";
import { z } from "zod";

import { meetingActions } from "@/lib/gateway";
import type { Result } from "@/lib/types";
import { findUser, USER_COOKIE } from "@/lib/users";

const request = z.object({ notes: z.string().trim().min(1).max(50_000), key: z.uuid() });

export async function generateActions(notes: string, key: string): Promise<Result> {
  const parsed = request.safeParse({ notes, key });
  if (!parsed.success) return { ok: false, message: "Cole as anotações antes de gerar (até 50.000 caracteres)." };

  const user = findUser((await cookies()).get(USER_COOKIE)?.value);
  return meetingActions(user.apiKey, parsed.data.notes, parsed.data.key);
}

export async function switchUser(id: string) {
  (await cookies()).set(USER_COOKIE, findUser(id).id, { httpOnly: true, sameSite: "lax" });
}
