'use strict';

const fs = require('fs');

module.exports = async () => {
  if (global.__TEST_PATHS__ && global.__TEST_PATHS__.dbFile && fs.existsSync(global.__TEST_PATHS__.dbFile)) {
    try {
      fs.unlinkSync(global.__TEST_PATHS__.dbFile);
    } catch (error) {
      // ignore
    }
  }
};
