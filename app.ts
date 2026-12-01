/*app.ts*/
import 'dotenv/config';
import express, { type Express } from 'express';
import { readPort } from '@/infra/http/server-config';

const PORT = readPort(process.env.PORT);
const app: Express = express();

function getRandomNumber(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1) + min);
}

app.get('/rolldice', (_req, res) => {
  res.send(getRandomNumber(1, 6).toString());
});

app.listen(PORT, () => {
  console.log(`Listening for requests on http://localhost:${PORT}`);
});
