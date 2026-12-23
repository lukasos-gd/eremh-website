// Shows a banner when a session is running right now. Built with textContent only.
(function () {
  var box = document.getElementById("live");
  if (!box || !window.fetch) return;
  function since(sec) {
    var m = Math.max(0, Math.round((Date.now() / 1000 - sec) / 60)), h = Math.floor(m / 60);
    return h ? h + "h " + (m % 60) + "m" : m + "m";
  }
  fetch("/api/live").then(function (r) { return r.json(); }).then(function (d) {
    if (!d.live || !d.live.length) return;
    d.live.forEach(function (s) {
      var row = document.createElement("div");
      row.className = "wrap live-row";
      var dot = document.createElement("span"); dot.className = "live-dot"; dot.textContent = "Live now";
      var txt = document.createElement("span");
      txt.textContent = ({snowball: "Snowball session", christmas: "Christmas session"}[s.kind] || "Session") + " hosted by " + s.host_name + " \u2013 running for " + since(s.started_at);
      row.appendChild(dot); row.appendChild(txt);
      box.appendChild(row);
    });
    box.hidden = false;
  }).catch(function () {});
})();
