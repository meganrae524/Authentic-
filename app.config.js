// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Reads app.json and lets a web build pick its base path:
//   GitHub Pages (meganrae524.github.io/Authentic-)  -> default "/Authentic-"
//   EAS Hosting (authentic.expo.app)                 -> WEB_BASE="" (served from the root)
module.exports = ({ config }) => {
  if (process.env.WEB_BASE !== undefined) {
    config.experiments = { ...(config.experiments ?? {}), baseUrl: process.env.WEB_BASE };
  }
  return config;
};
