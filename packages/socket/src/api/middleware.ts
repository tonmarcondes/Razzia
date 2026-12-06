import type { Context } from "hono"
import { bodyLimit } from "hono/body-limit"
import { createMiddleware } from "hono/factory"
import { StatusCodes } from "http-status-codes"
import type { SessionClaims } from "@razzia/common/types/auth"
import { SESSION_ROLES } from "@razzia/common/constants"
import { type ApiEnv } from "@razzia/socket/api/factory"
import { authMode } from "@razzia/socket/env"
import { getAccounts } from "@razzia/socket/services/accounts"
import { verifyToken } from "@razzia/socket/services/auth"

const UNAUTHORIZED = { error: "errors:auth.unauthorized" } as const

export const DEFAULT_BODY_LIMIT = 64 * 1024

export const QUIZZ_BODY_LIMIT = 1024 * 1024

export const limitBody = (
  maxSize: number,
  errorKey = "errors:invalidRequest",
) =>
  bodyLimit({
    maxSize,
    onError: (c) => c.json({ error: errorKey }, StatusCodes.REQUEST_TOO_LONG),
  })

const getBearerToken = (c: Context): string | undefined => {
  const header = c.req.header("Authorization")

  if (!header?.startsWith("Bearer ")) {
    return undefined
  }

  return header.slice("Bearer ".length)
}

export const readClaims = async (
  c: Context,
): Promise<SessionClaims | undefined> => {
  const token = getBearerToken(c)

  if (!token) {
    return undefined
  }

  try {
    return await verifyToken(token)
  } catch {
    return undefined
  }
}

export const requireSession = createMiddleware<ApiEnv>(async (c, next) => {
  const claims = await readClaims(c)

  if (!claims) {
    return c.json(UNAUTHORIZED, StatusCodes.UNAUTHORIZED)
  }

  c.set("claims", claims)

  await next()
})

export const requireManager = createMiddleware<ApiEnv>(async (c, next) => {
  const claims = await readClaims(c)

  if (!claims || claims.role !== SESSION_ROLES.MANAGER) {
    return c.json(UNAUTHORIZED, StatusCodes.UNAUTHORIZED)
  }

  if (authMode === "local" && getAccounts().current(claims).mustReset) {
    return c.json({ error: "errors:accounts.changeRequired" }, 403)
  }

  c.set("claims", claims)

  await next()
})

export const requireAdministrator = createMiddleware<ApiEnv>(
  async (c, next) => {
    if (authMode === "local") {
      getAccounts().admin(c.get("claims"))
    }

    await next()
  },
)
