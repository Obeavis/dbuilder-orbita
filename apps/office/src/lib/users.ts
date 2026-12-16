import "server-only";

// Usuários de demonstração do seed. No produto, o login vem do SSO do cliente.
export const demoUsers = [
  { id: "ana", name: "Ana", team: "Acme · Engenharia", apiKey: "orbita-demo-ana" },
  { id: "bruno", name: "Bruno", team: "Acme · Engenharia", apiKey: "orbita-demo-bruno" },
  { id: "carla", name: "Carla", team: "Acme · Marketing", apiKey: "orbita-demo-carla" },
  { id: "diego", name: "Diego", team: "Globex · Operações", apiKey: "orbita-demo-diego" },
];

export const USER_COOKIE = "orbita_user";

export const findUser = (id: string | undefined) => demoUsers.find((user) => user.id === id) ?? demoUsers[0]!;
