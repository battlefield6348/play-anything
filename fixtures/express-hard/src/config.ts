export const config = {
  base: process.env.API_BASE ?? '/v1',
  plugins: (process.env.PLUGINS ?? 'audit').split(','),
  extraRoutes: process.env.EXTRA_ROUTES,
};
