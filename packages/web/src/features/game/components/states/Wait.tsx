import { useTranslation } from "react-i18next"
import type { Avatar } from "@razzia/common/avatar"
import type { PlayerStatusDataMap } from "@razzia/common/types/game/status"
import Loader from "@razzia/web/components/Loader"
import AvatarView from "@razzia/web/features/avatars/AvatarView"

interface Props {
  data: PlayerStatusDataMap["WAIT"]
  avatar?: Avatar
}

const Wait = ({ data: { text }, avatar }: Props) => {
  const { t } = useTranslation()

  return (
    <section className="relative mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center gap-4 px-4 py-4">
      {avatar ? (
        <AvatarView
          avatar={avatar}
          className="size-[min(86vw,52dvh,28rem)] shrink-0"
        />
      ) : (
        <Loader className="h-30" />
      )}
      <h2 className="text-center text-3xl font-bold text-white drop-shadow-lg md:text-4xl lg:text-5xl">
        {t(text)}
      </h2>
    </section>
  )
}

export default Wait
