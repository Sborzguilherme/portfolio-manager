import express from 'express';
import cors from 'cors';
import router from './router';
import { connectMongoDB } from './db';
import { errorHandler } from './middlewares';

const app = express();
const port = process.env.SERVER_PORT || 8080;
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
const serverName = 'porfolio-manager';

async function main() {
  await connectMongoDB();

  // Confirming a reviewed statement sends all its rows at once
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(
    cors({
      origin: frontendUrl,
    }),
  );

  app.use(router);

  app.get('/health', (_req, res) => {
    res.send(`${serverName} server is live on port ${port}`);
  });

  app.use(errorHandler);

  app.listen(port, () => {
    console.log(`App listening on port ${port}`);
  });
}

main();
