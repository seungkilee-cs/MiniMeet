export const WS_GATEWAY_OPTIONS = {
  cors: {
    origin:
      process.env.NODE_ENV === 'production'
        ? process.env.CORS_ORIGINS?.split(',') || false
        : '*',
    credentials: true,
  },
} as const;
