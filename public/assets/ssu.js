(function () {
  var root = document.getElementById("ssu");
  function show(node) { root.textContent = ""; root.appendChild(node); }
  var LABEL = { normal: "Session", snowball: "Snowball session", christmas: "Christmas session" };

  $api("/api/me").then(function (res) {
    var me = res.data;
    if (!me.loggedIn) return show($loginBox("Log in with Discord to open the SSU page."));
    if (!me.ssu) return show($h("div", "alert", "This page is for people with the SSU role. If you just got the role, log out of the dashboard and log in again."));
    build();
  }).catch(function () { show($h("div", "alert", "The SSU page can't be reached right now.")); });

  function send(body, say, done) {
    say("Sent to the bot\u2026");
    $post("/api/ssu", body).then(function (res) {
      if (!res.ok) return done(false, res.data.error || "That didn't work.");
      $follow(res.data.id, function (status, message) { done(status === "done", message || (status === "done" ? "Done." : "That failed.")); });
    }).catch(function () { done(false, "Couldn't reach the website."); });
  }

  function build() {
    var wrap = $h("div"), status = $h("div", "tk-row"), note = $h("div"), panel = $h("div", "panel");
    function say(text, good) { note.textContent = ""; if (text) note.appendChild($h("div", "note" + (good ? " good" : ""), text)); }
    var kind = $h("select");
    Object.keys(LABEL).forEach(function (k) { var o = $h("option", "", LABEL[k]); o.value = k; kind.appendChild(o); });
    var text = $h("input"); text.type = "text"; text.maxLength = 200; text.placeholder = "Note for the announcement (optional)";
    var votes = $h("input"); votes.type = "number"; votes.min = 1; votes.max = 1000; votes.value = 5;
    var when = $h("input"); when.type = "text"; when.maxLength = 100; when.placeholder = "When, e.g. Saturday 18:00 (optional)";
    panel.appendChild($field("Session type", kind));
    panel.appendChild($field("Note (start only)", text));
    panel.appendChild($field("Votes required (vote only)", votes));
    panel.appendChild($field("When (vote only)", when));
    var b = {}; var row = $h("div", "btnrow");
    [["start", "Start", "btn primary small"], ["vote", "Post vote", "btn small"], ["end", "End", "btn small"]].forEach(function (d) {
      var el = $h("button", d[2], d[1]); el.type = "button"; b[d[0]] = el; row.appendChild(el);
    });
    panel.appendChild(row);
    wrap.appendChild($h("h2", "sub", "Running now")); wrap.appendChild(status); wrap.appendChild($h("div", "sp40"));
    wrap.appendChild(panel); wrap.appendChild(note); show(wrap);

    function refresh() {
      $api("/api/ssu").then(function (res) {
        status.textContent = "";
        if (!res.ok) return status.appendChild($h("span", "", "Can't load the status."));
        var l = res.data.live;
        status.appendChild($h("span", "", l.length ? l.map(function (s) { return LABEL[s.kind] + " (host " + s.host_name + ", since " + $fmt.date(s.started_at) + ")"; }).join("; ") : "Nothing is running."));
      }).catch(function () {});
    }
    function act(action) {
      var body = { action: action, kind: kind.value };
      if (action === "start") body.note = text.value;
      if (action === "vote") { body.votes_required = parseInt(votes.value, 10); body.when = when.value; if (!(body.votes_required >= 1 && body.votes_required <= 1000)) return say("Votes required must be 1 to 1000."); }
      if (kind.value === "christmas" && action !== "end" && !confirm("The Christmas session pings @everyone. Continue?")) return;
      if (action === "end" && !confirm("End the " + LABEL[kind.value].toLowerCase() + "?")) return;
      Object.keys(b).forEach(function (k) { b[k].disabled = true; });
      send(body, say, function (ok, message) {
        say(message, ok); Object.keys(b).forEach(function (k) { b[k].disabled = false; }); setTimeout(refresh, 1500);
      });
    }
    Object.keys(b).forEach(function (k) { b[k].addEventListener("click", function () { act(k); }); });
    refresh();
  }
})();
