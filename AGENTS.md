<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->

## Next.js command restriction

Do not run Next.js build or development-server commands in this workspace. This includes `next build`, `next dev`, `npm run build`, `npm run dev`, `pnpm build`, and `pnpm dev`. Use non-server validation such as `tsc --noEmit` only when validation is needed.
