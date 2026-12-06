import clsx from "clsx"
import { useEffect, useState } from "react"
import useSound from "use-sound"
import type { ManagerStatusDataMap } from "@razzia/common/types/game/status"
import AnswerButton from "@razzia/web/features/game/components/AnswerButton"
import AnswerNote from "@razzia/web/features/game/components/AnswerNote"
import {
  ANSWERS_COLORS,
  ANSWERS_LABELS,
  SFX,
} from "@razzia/web/features/game/utils/constants"
import { calculatePercentages } from "@razzia/web/features/game/utils/score"
import { QUESTION_REGISTRY } from "@razzia/web/features/questions"

interface Props {
  data: ManagerStatusDataMap["SHOW_RESPONSES"]
}

const Responses = ({ data }: Props) => {
  const { question, answers, responses, solutions, type, note } = data
  const { ResponsesComponent } = QUESTION_REGISTRY[type]
  const percentages = calculatePercentages(responses)
  const [isMusicPlaying, setIsMusicPlaying] = useState(false)

  const [sfxResults] = useSound(SFX.RESULTS_SOUND, {
    volume: 0.2,
  })

  const [playMusic, { stop: stopMusic }] = useSound(SFX.ANSWERS.MUSIC, {
    volume: 0.2,
    onplay: () => {
      setIsMusicPlaying(true)
    },
    onend: () => {
      setIsMusicPlaying(false)
    },
  })

  useEffect(() => {
    stopMusic()
    sfxResults()
  }, [responses, playMusic, stopMusic, sfxResults])

  useEffect(() => {
    if (!isMusicPlaying) {
      playMusic()
    }
  }, [isMusicPlaying, playMusic])

  useEffect(() => {
    stopMusic()
  }, [playMusic, stopMusic])

  if (ResponsesComponent) {
    return (
      <div className="flex h-full flex-1 flex-col items-center justify-center gap-8 pb-4">
        <h2 className="text-center text-2xl font-bold text-white drop-shadow-lg md:text-4xl lg:text-5xl">
          {question}
        </h2>
        <ResponsesComponent data={data} />
        <AnswerNote note={note} />
      </div>
    )
  }

  return (
    <div className="flex h-full flex-1 flex-col justify-between">
      <div className="mx-auto inline-flex h-full w-full max-w-7xl flex-1 flex-col items-center justify-center gap-5">
        <h2 className="text-center text-2xl font-bold text-white drop-shadow-lg md:text-4xl lg:text-5xl">
          {question}
        </h2>

        <div
          className={`mt-10 mb-8 grid h-40 w-full max-w-3xl gap-4 px-2`}
          style={{ gridTemplateColumns: `repeat(${answers.length}, 1fr)` }}
        >
          {answers.map((_, key) => (
            <div
              key={key}
              className={clsx(
                "relative min-h-0 self-end rounded-md",
                ANSWERS_COLORS[key],
              )}
              role="img"
              aria-label={`${ANSWERS_LABELS[key]}: ${responses[key] || 0}`}
              style={{ height: percentages[key] ?? "0%" }}
            >
              <span className="absolute bottom-full mb-1 w-full rounded-md bg-black/60 text-center text-xl font-bold text-white tabular-nums drop-shadow-md">
                {responses[key] || 0}
              </span>
              <span
                aria-hidden="true"
                className="absolute top-full mt-1 w-full text-center font-bold text-white drop-shadow-md"
              >
                {ANSWERS_LABELS[key]}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <AnswerNote note={note} />
        <div className="mx-auto mb-4 grid w-full max-w-7xl grid-cols-2 gap-1 rounded-full px-2 text-lg font-bold text-white md:text-xl">
          {answers.map((answer, key) => (
            <AnswerButton
              key={key}
              className={clsx(ANSWERS_COLORS[key], {
                "opacity-65": solutions && !solutions.includes(key),
              })}
              label={ANSWERS_LABELS[key]}
              correct={solutions ? solutions.includes(key) : undefined}
            >
              <span className="flex items-center justify-between gap-2">
                <span>{answer}</span>
                <span className="shrink-0 rounded-md bg-black/30 px-2 font-bold tabular-nums">
                  {responses[key] || 0}
                </span>
              </span>
            </AnswerButton>
          ))}
        </div>
      </div>
    </div>
  )
}

export default Responses
