<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Stack del proyecto

- **ORM:** Drizzle ORM con PostgreSQL (`drizzle-orm/node-postgres`), instancia expuesta desde `src/db/db.ts` mediante `drizzle(process.env.DATABASE_URL!)`.
- **Migraciones:** generar siempre con `pnpm run migration:generate --name=<migration name>`. No crear archivos de migración manualmente en `drizzle/`.
- **Logger:** Pino (`src/lib/logger.ts`), expuesto como `logger`. Usar `logger.info(...)` en lugar de `console.log`.
- **UI:** Componentes shadcn/ui en `src/components/ui/`, configurados en `components.json` (estilo `base-lyra`, RSC, Tailwind CSS variables, iconos Remix Icon).

## Convenciones de UI

- Toda la UI nueva o modificada debe ser responsive y funcionar correctamente en móvil, tablet y escritorio.
- Al trabajar en la UI, no crear nuevos componentes que ya existan en shadcn/ui.
- Si un componente de shadcn/ui no está agregado al proyecto, instalarlo con `pnpm dlx shadcn@latest add <componente>` antes de usarlo.
- **Todos los textos visibles de la web deben estar en inglés.** No usar español en strings de interfaz, mensajes de error visibles al usuario, etiquetas, placeholders, ni textos de página. Los mensajes de log del servidor son opcionales pero se recomienda mantenerlos en inglés.
- El componente que muestra la foto del usuario (`UserAvatar`) debe cachearse con `React.memo` para evitar re-renders innecesarios.
- **Suspense y Skeleton para componentes asíncronos:** cuando un componente de interfaz de usuario utilice alguna función con `await` (lectura de sesión, consultas a base de datos, Server Actions, etc.), el componente padre donde se utilice debe envolverlo con `<Suspense fallback={<Skeleton ... />} />` y crear un archivo `loading.tsx` por segmento de ruta cuando aplique, para que el usuario nunca vea una pantalla en blanco mientras se resuelven los datos.

## Gráficos (Charts)

- Cuando vayas a trabajar con gráficos, siempre lee `docs/charts.md` como documentación de referencia antes de escribir código. El proyecto usa Recharts con los componentes de shadcn/ui (`ChartContainer`, `ChartTooltip`, `ChartTooltipContent`, `ChartLegend`, `ChartLegendContent`) definidos en `docs/charts.md`.
