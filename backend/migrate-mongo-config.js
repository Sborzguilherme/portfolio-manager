require('dotenv').config();

// Inside Docker Compose the backend gets DB_HOST / DB_PORT / DB_NAME (see docker-compose.yaml).
// Running from the host machine falls back to the root .env values (Mongo's published port).
const {
  DB_HOST,
  DB_PORT,
  DB_NAME,
  MONGODB_HOST,
  MONGODB_EXTERNAL_PORT,
  MONGODB_DATABASE,
} = process.env;

const dbHost = DB_HOST || MONGODB_HOST || 'localhost';
const dbPort = DB_PORT || MONGODB_EXTERNAL_PORT || '7017';
const dbName = DB_NAME || MONGODB_DATABASE;

const config = {
  mongodb: {
    url: `mongodb://${dbHost}:${dbPort}`,
    databaseName: dbName,
  },

  // The migrations dir, can be an relative or absolute path. Only edit this when really necessary.
  migrationsDir: 'migrations',

  // The mongodb collection where the applied changes are stored. Only edit this when really necessary.
  changelogCollectionName: 'changelog',

  // The file extension to create migrations and search for in migration dir
  migrationFileExtension: '.js',

  // Enable the algorithm to create a checksum of the file contents and use that in the comparison to determine
  // if the file should be run.  Requires that scripts are coded to be run multiple times.
  useFileHash: false,

  // Don't change this, unless you know what you're doing
  moduleSystem: 'commonjs',
};

module.exports = config;
