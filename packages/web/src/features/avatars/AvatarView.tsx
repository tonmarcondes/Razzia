import { memo } from "react"
import { isRealisticAvatar, type Avatar } from "@razzia/common/avatar"
import BuildingToyAvatar from "./BuildingToyAvatar"
import RealisticAvatar from "./RealisticAvatar"

const AvatarView = (props: {
  avatar: Avatar
  className?: string
  label?: string
}) =>
  isRealisticAvatar(props.avatar) ? (
    <RealisticAvatar {...props} avatar={props.avatar} />
  ) : (
    <BuildingToyAvatar {...props} />
  )

export default memo(AvatarView)
