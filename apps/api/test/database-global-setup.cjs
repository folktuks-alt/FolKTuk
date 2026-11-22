const {
  readEnvTestFile,
  verifyTestDatabaseTarget,
} = require('./database-test-guard.cjs');

module.exports = async function globalSetup() {
  const testConfiguration = readEnvTestFile();
  await verifyTestDatabaseTarget(testConfiguration);
};
