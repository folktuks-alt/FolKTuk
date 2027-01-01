if (process.env.NODE_ENV !== 'test') {
  throw new Error('API database tests require NODE_ENV=test.');
}

if (process.env.APP_ENV !== undefined && process.env.APP_ENV !== 'test') {
  throw new Error('API database tests require APP_ENV=test.');
}

process.env.APP_ENV = 'test';
