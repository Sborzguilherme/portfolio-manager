# Portfolio Manager — frontend

Vue 3 + Vite + TypeScript single-page app.

## Stack

- [Vue 3](https://vuejs.org) with `<script setup lang="ts">`
- [Vue Router](https://router.vuejs.org)
- [Naive UI](https://www.naiveui.com) components, with icons from [`@vicons/ionicons5`](https://www.xicons.org). Light/dark follows the OS setting.
- [TanStack Query](https://tanstack.com/query/latest/docs/framework/vue/overview) for data fetching
- [Chart.js](https://www.chartjs.org) via [vue-chartjs](https://vue-chartjs.org)

## Structure

```
src/
  api/client.ts         fetch wrapper; base URL from VITE_API_URL
  components/           shared components (layout, EmptyState)
  pages/                pages that don't belong to a module (Dashboard)
  modules/
    expenses/           pages/, components/, api.ts, types.ts
    investments/
    debts/
  router/index.ts       routes; `navRoutes` also drives the sidebar
```

Each module is independent and only talks to its own backend endpoints.

## Development

```sh
cp .env.example .env    # set VITE_API_URL
npm install
npm run dev             # http://localhost:5173
```

| Script | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check and production build |
| `npm run type-check` | Type-check only |
| `npm run lint` / `lint:fix` | ESLint |
| `npm run format` | Prettier |
