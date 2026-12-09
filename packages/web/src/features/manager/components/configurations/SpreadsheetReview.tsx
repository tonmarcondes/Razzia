import { Dialog } from "radix-ui"
import { useTranslation } from "react-i18next"
import type { SpreadsheetIssue } from "@razzia/web/features/manager/spreadsheet/kahoot"
import Button from "@razzia/web/components/Button"

export interface Review {
  subject: string
  count: number
  errors: Array<SpreadsheetIssue & { message?: string }>
  warnings: Array<SpreadsheetIssue & { message?: string }>
  confirm: () => void
}

interface Props {
  review: Review
  onClose: () => void
}

const SpreadsheetReview = ({ review, onClose }: Props) => {
  const { t } = useTranslation()
  const blocked = review.errors.length > 0

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl bg-background text-foreground shadow-xl">
          <section
            aria-label={t("manager:spreadsheet.review")}
            className="flex min-h-0 w-full min-w-0 flex-col"
          >
            <header className="shrink-0 border-b p-4">
              <Dialog.Title className="text-lg font-semibold">
                {t("manager:spreadsheet.review")}
              </Dialog.Title>
              <p
                role={blocked ? "alert" : "status"}
                className="mt-2 font-semibold"
              >
                {blocked
                  ? t("manager:spreadsheet.blocked", {
                      count: review.errors.length,
                    })
                  : t("manager:spreadsheet.ready")}
              </p>
            </header>
            <div className="min-h-0 min-w-0 space-y-4 overflow-x-hidden overflow-y-auto p-4 wrap-anywhere">
              <p className="font-semibold">
                {t("manager:spreadsheet.summary", {
                  subject: review.subject,
                  count: review.count,
                })}
              </p>
              {[
                { title: "blockers", items: review.errors },
                { title: "warnings", items: review.warnings },
              ]
                .filter((group) => group.items.length > 0)
                .map((group) => (
                  <div key={group.title}>
                    <h4 className="font-semibold">
                      {t(`manager:spreadsheet.${group.title}`)}
                    </h4>
                    <ul className="mt-2 list-disc space-y-2 pl-5">
                      {group.items.map((item, i) => (
                        <li key={i}>
                          {item.question &&
                            `${item.answer ?? "Q"}${item.question}`}
                          {!item.question &&
                            (item.row
                              ? t("manager:spreadsheet.row", { row: item.row })
                              : t("manager:spreadsheet.general"))}
                          :{" "}
                          {item.length !== undefined && item.limit !== undefined
                            ? t("manager:spreadsheet.fieldLength", {
                                count: item.length,
                                limit: item.limit,
                              })
                            : (item.message ??
                              t(`manager:spreadsheet.issues.${item.key}`))}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              <Dialog.Description>
                {t("manager:spreadsheet.limits")}
              </Dialog.Description>
            </div>
            <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4">
              <Button
                onClick={onClose}
                className="bg-accent text-accent-foreground"
              >
                {t("common:cancel")}
              </Button>
              <Button disabled={blocked} onClick={review.confirm}>
                {t("manager:spreadsheet.confirm")}
              </Button>
            </footer>
          </section>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export default SpreadsheetReview
