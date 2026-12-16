// Chaves e valores de demonstração, publicados no README de propósito.
export const tenants = [
  { id: "acme", name: "Acme" },
  { id: "globex", name: "Globex" },
];

export const teams = [
  { id: "acme-engineering", tenantId: "acme", name: "Engineering", monthlyLimit: 500_000_000, initialSpent: 0 },
  { id: "acme-marketing", tenantId: "acme", name: "Marketing", monthlyLimit: 1_000_000, initialSpent: 790_000 },
  { id: "globex-operations", tenantId: "globex", name: "Operations", monthlyLimit: 500_000_000, initialSpent: 0 },
];

export const users = [
  { id: "ana", tenantId: "acme", teamId: "acme-engineering", name: "Ana", role: "admin", apiKey: "orbita-demo-ana" },
  { id: "bruno", tenantId: "acme", teamId: "acme-engineering", name: "Bruno", role: "member", apiKey: "orbita-demo-bruno" },
  { id: "carla", tenantId: "acme", teamId: "acme-marketing", name: "Carla", role: "member", apiKey: "orbita-demo-carla" },
  { id: "diego", tenantId: "globex", teamId: "globex-operations", name: "Diego", role: "admin", apiKey: "orbita-demo-diego" },
] as const;

export const revokedApiKeys = [{ userId: "bruno", tenantId: "acme", apiKey: "orbita-demo-revogada" }];
