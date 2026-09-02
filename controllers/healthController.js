/**
 * GET /api/health
 * Simple health check endpoint to verify the API is running.
 */
async function getHealth(req, res, next) {
  try {
    res.status(200).json({
      success: true,
      message: 'API is running',
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { getHealth };
