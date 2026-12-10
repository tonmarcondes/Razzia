import type { Avatar } from "@razzia/common/avatar"
import { colors } from "./palette"
const AvatarHair = ({ avatar: a }: { avatar: Avatar }) => {
  const hair = colors[a.hairColor]

  return (
    <>
      {a.hair !== "bald" && (
        <g fill={hair}>
          {a.hair === "afro" ? (
            <path d="M12 27Q6 16 15 12q0-10 10-7 7-8 14 0 12-3 12 7 9 5 1 15h-7V18H19v9z" />
          ) : (
            (() => {
              if (a.hair === "balding") {
                return <path d="M14 18h6v12h-6zm30 0h6v12h-6z" />
              }

              if (a.hair === "mohawk") {
                return <path d="M28 6h8v19h-8z" />
              }

              if (a.hair === "spiky") {
                return (
                  <path d="M14 22V11h5V6h6v4h5V3h6v7h5V7h5v5h5v10H38v-5H25v5z" />
                )
              }

              if (a.hair === "curly") {
                return (
                  <path d="M14 27V18q-3-7 5-8 2-7 9-3 7-6 12 0 10-3 10 7v12h-6v-7q-6 5-11-1-5 5-12 0v9z" />
                )
              }

              return (
                <path d="M14 27V20q0-12 18-12t18 12v7h-6v-9q-12 4-24 0v9z" />
              )
            })()
          )}
          {a.hair === "sideFringe" && <path d="M18 17h25v5H32v5H22v5h-4z" />}
          {a.hair === "bun" && <ellipse cx="32" cy="8" rx="9" ry="6" />}
          {a.hair === "braids" && (
            <path d="M13 20h6v9h-4v9h4v9h-6zm32 0h6v27h-6v-9h4v-9h-4z" />
          )}
        </g>
      )}
    </>
  )
}

export default AvatarHair
