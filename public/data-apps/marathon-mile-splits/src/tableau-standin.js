// Stand-in for the Tableau Extensions API: only the calls app.js makes, answered from data.json
// (written by scripts/data-apps/marathon-mile-splits.py).
(function () {
  'use strict';

  function queryAsync() {
    // Fetched on every call, so the app's Retry button makes a real new request.
    return fetch('data.json', { cache: 'no-cache' }).then(function (res) {
      if (!res.ok) throw new Error('data.json returned HTTP ' + res.status);
      return res.json();
    }).then(function (file) {
      var rows = [];
      file.runners.forEach(function (r) {
        r.splits.forEach(function (s) { // [mile, split seconds, elapsed seconds]
          rows.push({
            name: r.name,
            gender: r.gender,
            place: r.place,
            mile_number: s[0],
            split_distance_miles: s[0] === 26.2 ? 0.2 : 1, // the last marker covers 0.2 miles
            split_time_seconds: s[1],
            elapsed_time_seconds: s[2]
          });
        });
      });
      return { data: rows };
    });
  }

  window.tableau = {
    extensions: {
      initializeAsync: function () { return Promise.resolve(); },
      workbook: {
        getAllDataSourcesAsync: function () {
          return Promise.resolve([{ id: 'data.json', queryAsync: queryAsync }]);
        }
      }
    }
  };
})();
