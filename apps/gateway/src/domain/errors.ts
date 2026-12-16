export class AppError extends Error {
  constructor(
    readonly status: 401 | 402 | 403 | 404 | 409 | 422 | 502,
    readonly code: string,
    message: string,
    readonly details: { fields?: Record<string, string>; requestId?: string } = {},
  ) {
    super(message);
  }
}

export const unauthenticated = () =>
  new AppError(401, "UNAUTHENTICATED", "Chave de API ausente, inválida ou revogada.");
