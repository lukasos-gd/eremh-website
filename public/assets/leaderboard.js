(function () {
  var box = document.getElementById("board");
  function show(node) { box.textContent = ""; box.appendChild(node); }
  $api("/api/leaderboard").then(function (res) {
    if (res.status === 401) return show($loginBox("Log in with Discord to see the leaderboard."));
    if (!res.ok) return show($h("div", "alert", "Couldn't load the leaderboard."));
    var rows = res.data.rows;
    if (!rows.length) return show($h("p", "empty", "Nobody is on the board yet. Use !work in our Discord server to get on it."));
    var list = $h("div");
    rows.forEach(function (r) {
      var row = $h("div", "lb-row" + (r.id === res.data.me ? " me" : "") + (r.rank <= 3 ? " top3" : ""));
      row.appendChild($h("span", "pos", String(r.rank)));
      row.appendChild($h("span", "", r.name));
      row.appendChild($h("span", "money", $fmt.money(r.total)));
      list.appendChild(row);
    });
    show(list);
  }).catch(function () { show($h("div", "alert", "The leaderboard can't be reached right now.")); });
})();
