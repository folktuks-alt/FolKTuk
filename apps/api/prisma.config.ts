import { config as loadDotEnv } from "dotenv";
import { resolve } from "node:path";
import { defineConfig } from "prisma/config";
import {
  getEnvironmentFileName,
  getPrismaDatasourceUrl,
} from "./src/prisma/database-config";

loadDotEnv({
  path: resolve(process.cwd(), getEnvironmentFileName()),
  override: false,
});
const datasourceUrl = getPrismaDatasourceUrl();

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: datasourceUrl,
  },
});
