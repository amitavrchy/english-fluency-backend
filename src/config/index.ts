import { appConfig } from './app.config.js';
import { databaseConfig } from './database.config.js';

export { envSchema, type Env } from './configuration.js';
export { appConfig, type AppConfig } from './app.config.js';
export { databaseConfig, type DatabaseConfig } from './database.config.js';

/** Passed to ConfigModule.forRoot({ load }). */
export const configLoaders = [appConfig, databaseConfig];
