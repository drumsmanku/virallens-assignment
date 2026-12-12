import fs from "fs";
import { createApp } from "./app";
import { env } from "./config/env";

fs.mkdirSync(env.uploadDir, { recursive: true });

const app = createApp();

app.listen(env.port, () => {
  console.log(`ViralLens API listening on :${env.port}`);
});
