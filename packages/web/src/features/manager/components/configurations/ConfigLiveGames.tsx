import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import Button from "@razzia/web/components/Button"
import QuestionMedia from "@razzia/web/components/QuestionMedia"
import AvatarView from "@razzia/web/features/avatars/AvatarView"
import { api, unwrap } from "@razzia/web/lib/api"

const ConfigLiveGames = () => {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<string | null>(null)
  const list = useQuery({
    queryKey: ["liveGames"],
    queryFn: () => unwrap(api.monitor.games.$get()),
    refetchInterval: 5000,
    retry: false,
  })
  const detail = useQuery({
    queryKey: ["liveGame", selected],
    queryFn: () =>
      unwrap(api.monitor.games[":id"].$get({ param: { id: selected ?? "" } })),
    enabled: selected !== null,
    refetchInterval: 1000,
    retry: false,
  })
  const state = detail.data

  return (
    <section
      className="min-h-0 space-y-4 overflow-auto p-1"
      aria-label={t("manager:live.title")}
    >
      <p>{t("manager:live.description")}</p>
      {list.isError && <p role="alert">{t("manager:live.unavailable")}</p>}
      {!list.isError && !list.data && (
        <p role="status">{t("manager:accounts.loading")}</p>
      )}
      {list.data?.games.length === 0 && <p>{t("manager:live.empty")}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {!list.isError &&
          list.data?.games.map((game) => (
            <article key={game.id} className="space-y-2 rounded-lg border p-3">
              <h3 className="font-semibold">{game.subject}</h3>
              <p>
                {t("manager:live.teacher")}:{" "}
                {game.teacher ?? t("manager:live.unknown")}
              </p>
              <p>
                {t("manager:live.participants", { count: game.playerCount })}
              </p>
              <p>{t(`manager:live.phases.${game.phase}`)}</p>
              <p>
                {t("manager:live.progress", {
                  current: game.questionNumber,
                  total: game.totalQuestions,
                })}
              </p>
              {!game.managerConnected && (
                <p>{t("manager:live.hostDisconnected")}</p>
              )}
              <Button onClick={() => setSelected(game.id)}>
                {t("manager:live.observe")}
              </Button>
            </article>
          ))}
      </div>
      {selected && (
        <section
          className="space-y-3 rounded-lg border p-4"
          aria-label={t("manager:live.observation")}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{t("manager:live.observation")}</h3>
            <Button onClick={() => setSelected(null)}>
              {t("common:close")}
            </Button>
          </div>
          {detail.isError && <p role="alert">{t("manager:live.ended")}</p>}
          {state && !detail.isError && (
            <>
              <p>
                {state.subject} — {t(`manager:live.phases.${state.phase}`)}
              </p>
              <p>
                {t("manager:live.responses", {
                  count: state.answered,
                  total: state.playerCount,
                })}
              </p>
              {state.question && (
                <h4 className="text-lg font-semibold wrap-anywhere">
                  {state.question}
                </h4>
              )}
              <QuestionMedia media={state.media} autoPlay={false} />
              <ol className="space-y-2">
                {state.answers.map((answer, index) => (
                  <li key={index} className="rounded border p-2 wrap-anywhere">
                    {String.fromCharCode(65 + index)}: {answer}
                    {state.responses && (
                      <span className="ml-2 font-semibold">
                        ({state.responses[index] ?? 0})
                      </span>
                    )}
                    {state.solutions?.includes(index) && <span> ✓</span>}
                  </li>
                ))}
              </ol>
              {state.note && <p className="wrap-anywhere">{state.note}</p>}
              <h4 className="font-semibold">{t("manager:live.ranking")}</h4>
              <ol className="space-y-2">
                {state.leaderboard.map((player, index) => (
                  <li key={player.username} className="flex items-center gap-2">
                    {index + 1}.{" "}
                    {player.avatar && (
                      <AvatarView
                        avatar={player.avatar}
                        className="h-12 w-10"
                      />
                    )}{" "}
                    <span className="min-w-0 wrap-anywhere">
                      {player.username}
                    </span>{" "}
                    — {player.points}
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      )}
    </section>
  )
}

export default ConfigLiveGames
