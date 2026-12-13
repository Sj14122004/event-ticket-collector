import express from 'express';
import cors from 'cors';

/** Builds the Express application (kept separate from server.ts so tests can import it). */
export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  return app;
}
