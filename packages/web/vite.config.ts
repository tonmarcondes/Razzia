import type { IncomingMessage, ServerResponse } from "node:http"
import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import react from "@vitejs/plugin-react"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "url"
import { defineConfig, type Plugin } from "vite"
import { renderBrandingMetadata } from "@razzia/common/src/branding-metadata.ts"
import { ACCEPTED_MEDIA_TYPES } from "@razzia/common/src/constants.ts"
import { brandingSchema } from "@razzia/common/src/validators/branding.ts"
import packageJson from "../../package.json" with { type: "json" }

const configDir = (name: string) =>
  process.env.CONFIG_PATH
    ? path.resolve(process.env.CONFIG_PATH, name)
    : fileURLToPath(new URL(`../../config/${name}`, import.meta.url))

const brandingMimeTypes: Record<string, string> = {
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".css": "text/css",
  ".woff2": "font/woff2",
}

const mediaMimeTypes: Record<string, string> = Object.fromEntries(
  Object.entries(ACCEPTED_MEDIA_TYPES).map(([mime, { ext }]) => [ext, mime]),
)

const serveDir =
  (prefix: string, dir: string, mimeTypes: Record<string, string>) =>
  (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    if (!req.url?.startsWith(prefix)) {
      next()

      return
    }

    const [relative] = req.url.slice(prefix.length).split("?")
    const filePath = path.join(dir, relative)

    const isInsideDir = filePath.startsWith(dir + path.sep)

    if (
      !isInsideDir ||
      !fs.existsSync(filePath) ||
      !fs.statSync(filePath).isFile()
    ) {
      res.statusCode = 404
      res.end()

      return
    }

    res.setHeader(
      "Content-Type",
      mimeTypes[path.extname(filePath)] ?? "application/octet-stream",
    )

    fs.createReadStream(filePath).pipe(res)
  }

const serveBranding = serveDir(
  "/branding/",
  configDir("branding"),
  brandingMimeTypes,
)

const serveMedia = serveDir("/media/", configDir("media"), mediaMimeTypes)

const servePage =
  (template: (_url: string) => string | Promise<string>) =>
  (
    req: IncomingMessage,
    res: ServerResponse,
    next: (_error?: unknown) => void,
  ) => {
    const { pathname } = new URL(req.url ?? "/", "http://localhost")

    if (
      !["GET", "HEAD"].includes(req.method ?? "") ||
      [
        "/api",
        "/ws",
        "/media",
        "/branding",
        "/assets",
        "/src",
        "/node_modules",
        "/@",
        "/__",
      ].some((prefix) => pathname.startsWith(prefix)) ||
      (pathname !== "/index.html" && path.extname(pathname))
    ) {
      next()

      return
    }

    const send = async () => {
      let theme = null

      try {
        const parsed = brandingSchema.safeParse(
          JSON.parse(
            fs.readFileSync(
              path.join(configDir("branding"), "theme.json"),
              "utf8",
            ),
          ),
        )
        theme = parsed.success ? parsed.data : null
      } catch {
        /* Use the default identity when branding is absent or malformed. */
      }

      const html = renderBrandingMetadata(
        await template(req.url ?? "/"),
        theme,
        process.env.PUBLIC_ORIGIN?.length
          ? process.env.PUBLIC_ORIGIN
          : `http://${req.headers.host ?? "localhost"}`,
      )
      res.setHeader("Content-Type", "text/html; charset=UTF-8")
      res.setHeader("Cache-Control", "no-store")
      res.end(req.method === "HEAD" ? undefined : html)
    }
    void send().catch(next)
  }

/** Serves the `config/branding` and `config/media` folders in `vite dev` and `vite preview` (nginx does this in prod). */
const configServer = (): Plugin => ({
  name: "razzia-config-server",
  configureServer(server) {
    server.middlewares.use(
      servePage((url) =>
        server.transformIndexHtml(
          url,
          fs.readFileSync(
            fileURLToPath(new URL("./index.html", import.meta.url)),
            "utf8",
          ),
        ),
      ),
    )
    server.middlewares.use(serveBranding)

    if (process.env.AUTH_MODE !== "local") {
      server.middlewares.use(serveMedia)
    }
  },
  configurePreviewServer(server) {
    server.middlewares.use(
      servePage(() =>
        fs.readFileSync(
          fileURLToPath(new URL("./dist/index.html", import.meta.url)),
          "utf8",
        ),
      ),
    )
    server.middlewares.use(serveBranding)

    if (process.env.AUTH_MODE !== "local") {
      server.middlewares.use(serveMedia)
    }
  },
})

const fromHere = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url))

const webPort = Number(process.env.WEB_PORT) || 3000
const socketUrl = `http://localhost:${Number(process.env.SOCKET_PORT) || 3001}`

const serverOptions = {
  port: webPort,
  proxy: {
    "/ws": {
      target: socketUrl,
      ws: true,
    },
    "/media": { target: socketUrl },
    "/api": {
      target: socketUrl,
    },
  },
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
  },
  plugins: [
    tanstackRouter({
      target: "react",
      routeToken: "layout",
      routesDirectory: "./src/pages",
      generatedRouteTree: "./src/route.gen.ts",
    }),
    react(),
    tailwindcss(),
    configServer(),
  ],
  resolve: {
    alias: {
      "@razzia/web": fileURLToPath(new URL("./src", import.meta.url)),
      "@razzia/common": fileURLToPath(
        new URL("../common/src", import.meta.url),
      ),
      "@razzia/socket": fileURLToPath(
        new URL("../socket/src", import.meta.url),
      ),
    },
  },
  server: {
    ...serverOptions,
    fs: {
      allow: [
        fromHere("."),
        fromHere("../common/src"),
        fromHere("../../node_modules"),
      ],
    },
  },
  preview: serverOptions,
  build: {
    chunkSizeWarningLimit: 2000,
  },
})
