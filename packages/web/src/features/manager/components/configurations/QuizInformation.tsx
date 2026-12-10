import { useQuery } from "@tanstack/react-query"
import { Info } from "lucide-react"
import { Dialog } from "radix-ui"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import Button from "@razzia/web/components/Button"
import { api, unwrap } from "@razzia/web/lib/api"

const QuizInformation = ({ id, subject }: { id: string; subject: string }) => {
  const [open, setOpen] = useState(false)
  const { t, i18n } = useTranslation()
  const { data, isError } = useQuery({
    queryKey: ["quizInformation", id],
    queryFn: () => unwrap(api.quizz[":id"].information.$get({ param: { id } })),
    enabled: open,
    staleTime: 0,
    retry: false,
  })

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          className="shrink-0 rounded p-2 hover:bg-accent"
          aria-label={t("manager:quizInformation.open", { subject })}
          title={t("manager:quizInformation.title")}
        >
          <Info className="size-5" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-auto rounded-xl bg-background p-5 text-foreground shadow-xl">
          <Dialog.Title className="text-lg font-semibold">
            {t("manager:quizInformation.title")}
          </Dialog.Title>
          <Dialog.Description className="wrap-anywhere">
            {subject}
          </Dialog.Description>
          {isError && (
            <p role="alert">{t("manager:quizInformation.unavailable")}</p>
          )}
          {!isError && !data && (
            <p role="status">{t("manager:accounts.loading")}</p>
          )}
          {data && !isError && (
            <dl className="space-y-2 wrap-anywhere">
              <dt className="font-semibold">
                {t("manager:quizInformation.creator")}
              </dt>
              <dd>{data.creator}</dd>
              <dt className="font-semibold">
                {t("manager:quizInformation.createdAt")}
              </dt>
              <dd>
                <time dateTime={data.createdAt}>
                  {new Date(data.createdAt).toLocaleString(i18n.language)}
                </time>
              </dd>
              <dt className="font-semibold">
                {t("manager:quizInformation.popularity")}
              </dt>
              <dd>
                {t("manager:quizInformation.games", {
                  count: data.gamesPlayed,
                })}
              </dd>
            </dl>
          )}
          <p className="text-sm">{t("manager:quizInformation.hint")}</p>
          <Dialog.Close asChild>
            <Button>{t("common:close")}</Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export default QuizInformation
