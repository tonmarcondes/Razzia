import { apiFactory } from "@razzia/socket/api/factory"
import {
  requireManager,
  requireAdministrator,
} from "@razzia/socket/api/middleware"
import { authMode } from "@razzia/socket/env"
import { getAccounts } from "@razzia/socket/services/accounts"
import Registry from "@razzia/socket/services/registry"

export const monitor = apiFactory
  .createApp()
  .use(async (c, next) => {
    c.header("Cache-Control", "private, no-store")

    if (authMode !== "local") {
      return c.json({ error: "errors:api.notFound" }, 404)
    }

    await next()
  })
  .use(requireManager)
  .use(requireAdministrator)
  .get("/games", (c) => {
    const games = Registry.getInstance()
      .getAllGames()
      .map((game) => {
        const host = getAccounts()
          .db.prepare(
            "SELECT u.display_name,r.started_at FROM game_runs r JOIN users u ON u.id=r.host_user_id WHERE r.id=?",
          )
          .get(game.gameId)
        const state = game.observe()

        return {
          id: game.gameId,
          subject: state.subject,
          teacher: host ? String(host.display_name) : null,
          startedAt: host ? String(host.started_at) : null,
          phase: state.phase,
          playerCount: state.playerCount,
          questionNumber: state.questionNumber,
          totalQuestions: state.totalQuestions,
          managerConnected: state.managerConnected,
        }
      })

    return c.json({ games })
  })
  .get("/games/:id", (c) => {
    const game = Registry.getInstance().getGameById(c.req.param("id"))

    if (!game) {
      return c.json({ error: "errors:game.notFound" }, 404)
    }

    const a = getAccounts(),
      user = a.admin(c.get("claims"))

    if (
      !a.db
        .prepare(
          "SELECT 1 FROM audit_events WHERE actor_id=? AND action='game.observe' AND resource_id=? LIMIT 1",
        )
        .get(user, game.gameId)
    ) {
      a.audit(user, "game.observe", game.gameId)
    }

    return c.json(game.observe())
  })
