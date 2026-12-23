(function () {
  var box = document.getElementById("board");
  function show(node) { box.textContent = ""; box.appendChild(node); }
  $api("/api/sessions").then(function (res) {
    if (!res.ok) return show($h("div", "alert", "Couldn't load the sessions."));
    var rows = res.data.sessions || [];
    if (!rows.length) return show($h("p", "empty", "No sessions have been logged yet."));
    var list = $h("div"), month = "";
    rows.forEach(function (s) {
      var m = new Date(s.started_at * 1000).toLocaleDateString(undefined, { month: "long", year: "numeric" });
      if (m !== month) { month = m; list.appendChild($h("h2", "sub", m)); }
      var row = $h("div", "log-row");
      row.appendChild($h("div", "meta", $fmt.day(s.started_at)));
      var body = $h("div");
      body.appendChild($h("h3", "", ({snowball: "Snowball session", christmas: "Christmas session"}[s.kind] || "Session") + " #" + s.id));
      body.appendChild($h("p", "reason", "Hosted by " + s.host_name));
      body.appendChild($h("div", "meta", $fmt.duration(s.ended_at - s.started_at) + " \u00b7 up to " + $fmt.num(s.max_players) + " players"));
      row.appendChild(body);
      list.appendChild(row);
    });
    show(list);
  }).catch(function () { show($h("div", "alert", "The sessions can't be reached right now.")); });
  // the live banner (live.js) fills #live by itself
})();
