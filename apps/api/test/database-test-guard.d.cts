declare const databaseTestGuard: {
  readonly PINNED_NEON_PROJECT_ID: string;
  readonly ALLOWED_BRANCH_NAME: string;
  readEnvTestFile(envFilePath?: string): NodeJS.ProcessEnv;
  verifyTestDatabaseTarget(
    configuration: NodeJS.ProcessEnv,
    fetchImpl?: typeof fetch,
    options?: { expectedProjectId?: string; envFilePath?: string },
  ): Promise<void>;
};

export = databaseTestGuard;
