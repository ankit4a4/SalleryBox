const CompanySettings = require('../models/CompanySettings');

const EDITABLE_FIELDS = [
  'companyName',
  'logo',
  'officeAddress',
  'officeLatitude',
  'officeLongitude',
  'allowedRadiusMeters',
  'lateAfterHour',
  'lateAfterMinute',
  'checkOutFromHour',
  'checkOutFromMinute',
  'checkOutToHour',
  'checkOutToMinute',
];

/**
 * Always operates on the single existing document, creating it with
 * defaults on first access. This is the only place allowed to read/write
 * CompanySettings, which keeps the "exactly one config" rule enforced
 * in one spot instead of relying on callers to behave.
 */
async function getSettings() {
  let settings = await CompanySettings.findOne();
  if (!settings) {
    settings = await CompanySettings.create({});
  }
  return settings;
}

async function updateSettings(updates) {
  const settings = await getSettings();

  EDITABLE_FIELDS.forEach((field) => {
    if (updates[field] !== undefined) {
      settings[field] = updates[field] === '' ? null : updates[field];
    }
  });

  await settings.save();
  return settings;
}

module.exports = { getSettings, updateSettings };