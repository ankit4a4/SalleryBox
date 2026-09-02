const mongoose = require('mongoose');

/**
 * Establishes connection to MongoDB Atlas using Mongoose.
 * Exits the process on fatal initial connection failure, since the
 * server has no useful function without a database connection.
 */
async function connectDB() {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    console.error('[Database] MONGODB_URI is not defined in environment variables.');
    process.exit(1);
  }

  try {
    mongoose.set('strictQuery', true);

    await mongoose.connect(mongoUri);

    console.log('[Database] MongoDB connected successfully.');
  } catch (error) {
    console.error('[Database] Initial MongoDB connection failed:', error.message);
    process.exit(1);
  }

  // Ongoing connection event handling
  mongoose.connection.on('connected', () => {
    console.log('[Database] Mongoose connected to MongoDB Atlas.');
  });

  mongoose.connection.on('error', (err) => {
    console.error('[Database] Mongoose connection error:', err.message);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[Database] Mongoose disconnected from MongoDB Atlas.');
  });

  // Graceful shutdown
  process.on('SIGINT', async () => {
    await mongoose.connection.close();
    console.log('[Database] Mongoose connection closed due to app termination.');
    process.exit(0);
  });
}

module.exports = connectDB;
