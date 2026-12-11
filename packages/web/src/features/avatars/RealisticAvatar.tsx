import { memo, useId, useState } from "react"
import type { RealisticAvatarModel } from "@razzia/common/avatar"
import { getBranding } from "@razzia/web/branding"
import BuildingToyAvatar from "./BuildingToyAvatar"
import catalog from "./realistic-catalog.json"

interface Layer {
  src: string
  order: number
  crop?: string
  y?: number
}

const clothesLayer = (avatar: RealisticAvatarModel) => {
  if (avatar.clothes === "tshirt" && avatar.clothesColor === "green") {
    return undefined
  }

  if (avatar.clothes === "tshirt" || avatar.clothes === "hoodie") {
    return catalog.clothesColors[avatar.clothes][avatar.clothesColor]
  }

  return catalog.clothes[avatar.clothes]
}

const RealisticAvatar = ({
  avatar,
  className = "size-14",
  label = "Avatar",
}: {
  avatar: RealisticAvatarModel
  className?: string
  label?: string
}) => {
  const id = useId().replace(/:/g, "")
  const [failed, setFailed] = useState(false)

  if (failed) {
    return (
      <BuildingToyAvatar avatar={avatar} className={className} label={label} />
    )
  }

  const skin = catalog.skin[avatar.skin]
  const clothes = clothesLayer(avatar)
  const layers: Layer[] = [
    ...catalog.hairColors[avatar.hair][avatar.hairColor],
    { src: skin.base, order: 0, crop: clothes ? "head" : undefined },
    ...(clothes
      ? [{ src: clothes.src, order: 5, crop: "clothes", y: clothes.y }]
      : []),
    ...(avatar.ears === "normal" ? [{ src: skin.ears, order: 23 }] : []),
    { src: skin.hands, order: 30, crop: clothes ? "hands" : undefined },
    ...catalog.accessories.glasses[avatar.glasses],
    ...catalog.accessories.headset[avatar.headset],
    ...catalog.accessories.neck[avatar.neck],
    ...catalog.accessories.earrings[avatar.earrings],
    ...catalog.accessories.badge[avatar.badge],
    ...catalog.hats[avatar.hat],
    ...catalog.hand[avatar.hand],
    ...catalog.details.detail[avatar.detail].map((layer) => ({
      ...layer,
      order: layer.order === 22 ? 24 : layer.order,
    })),
    ...catalog.face.eyes[avatar.eyes][avatar.skin],
    ...catalog.blackEyes[avatar.eyes],
    ...catalog.face.brows[avatar.brows][avatar.skin],
    ...catalog.face.nose[avatar.nose][avatar.skin],
    ...catalog.face.ears[avatar.ears][avatar.skin],
    ...catalog.face.mouth[avatar.mouth][avatar.skin],
    ...catalog.lipstick[avatar.mouth][avatar.lipstick],
    ...catalog.shadow[avatar.shadow],
  ].sort((a, b) => a.order - b.order)
  const logo = getBranding()?.logo

  return (
    <svg
      viewBox="0 0 1024 1024"
      role="img"
      aria-label={label}
      data-avatar-style="realistic"
      className={className}
    >
      <defs>
        <clipPath id={`${id}-head`}>
          <path d="M0 0H1024V558H573C572 579 578 591 592 602C591 621 555 645 510 645C467 645 434 623 427 603C445 590 451 577 449 558H0Z" />
        </clipPath>
        <clipPath id={`${id}-clothes`}>
          <path d="M0 550H1024V1024H0Z" />
        </clipPath>
        <clipPath id={`${id}-hands`}>
          <path d="M0 680H1024V1024H0Z" />
        </clipPath>
      </defs>
      {layers.map((layer, index) => (
        <g
          key={`${layer.src}-${index}`}
          clipPath={layer.crop ? `url(#${id}-${layer.crop})` : undefined}
        >
          <image
            href={layer.src}
            x="0"
            y={layer.y ?? 0}
            width="1024"
            height="1024"
            onError={() => setFailed(true)}
          />
          {layer.order === 5 &&
            logo &&
            ["uniformNavy", "uniformGrey"].includes(avatar.clothes) && (
              <image
                href={logo}
                x="565"
                y="675"
                width="90"
                height="25"
                preserveAspectRatio="xMidYMid meet"
              />
            )}
        </g>
      ))}
    </svg>
  )
}

export default memo(RealisticAvatar)
