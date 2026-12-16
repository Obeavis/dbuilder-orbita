import { cookies } from "next/headers";

import { Workspace } from "@/components/workspace";
import { getBudget } from "@/lib/gateway";
import { demoUsers, findUser, USER_COOKIE } from "@/lib/users";

export default async function Page() {
  const user = findUser((await cookies()).get(USER_COOKIE)?.value);
  const budget = await getBudget(user.apiKey);
  // Só nome e equipe vão para o navegador: a chave fica aqui.
  const users = demoUsers.map(({ id, name, team }) => ({ id, name, team }));

  // A key zera o texto e o resultado ao trocar de pessoa: pode ser outro cliente.
  return <Workspace key={user.id} userId={user.id} users={users} initialBudget={budget} />;
}
