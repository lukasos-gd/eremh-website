(function () {
  var box = document.getElementById("board");
  function show(node) { box.textContent = ""; box.appendChild(node); }
  var LIMIT = 1000;
  var STATUS = { pending: ["warn", "Waiting for review"], accepted: ["ok", "Accepted"], denied: ["ban", "Denied"] };

  Promise.all([$api("/api/me"), $api("/api/applications")]).then(function (all) {
    var me = all[0].data;
    if (!me.loggedIn) return show($loginBox("Log in with Discord to apply."));
    if (!all[1].ok) return show($h("div", "alert", "The applications can't be loaded right now."));
    build(all[1].data);
  }).catch(function () { show($h("div", "alert", "The applications can't be reached right now.")); });

  function build(data) {
    var wrap = $h("div");
    if (data.mine.length) {
      wrap.appendChild($h("h2", "sub", "Your applications"));
      data.mine.forEach(function (a) {
        var row = $h("div", "tk-row"), left = $h("div");
        left.appendChild($h("b", "", a.form_title + " \u2013 #" + a.id));
        left.appendChild($h("div", "meta", "sent " + $fmt.date(a.submitted_at) + (a.decided_at ? " \u00b7 decided " + $fmt.date(a.decided_at) : "")));
        if (a.reason && a.status !== "pending") left.appendChild($h("div", "pre", "Reason: " + a.reason));
        var st = STATUS[a.status] || ["other", a.status];
        row.appendChild(left); row.appendChild($h("div", "stamp " + st[0], st[1]));
        wrap.appendChild(row);
      });
      wrap.appendChild($h("div", "sp40"));
    }
    wrap.appendChild($h("h2", "sub", "Open applications"));
    if (!data.forms.length) wrap.appendChild($h("p", "empty", "There are no applications right now."));
    data.forms.forEach(function (f) { wrap.appendChild(card(f)); });
    show(wrap);
  }

  function card(f) {
    var c = $h("div", "formcard");
    c.appendChild($h("h2", "", f.title));
    if (f.description) c.appendChild($h("p", "pre", f.description));
    if (!f.open) { c.appendChild($h("div", "note", "This application is closed right now. Check back later.")); return c; }
    var open = $h("button", "btn primary small", "Apply"); open.type = "button";
    var row = $h("div", "btnrow"); row.appendChild(open); c.appendChild(row);
    open.addEventListener("click", function () { open.hidden = true; c.appendChild(form(f, open)); });
    return c;
  }

  function form(f, openBtn) {
    var panel = $h("div", "panel"), inputs = [], out = $h("div");
    f.questions.forEach(function (q, i) {
      var el = $h("textarea"); el.maxLength = LIMIT; el.rows = 3;
      var count = $h("small", "", "0/" + LIMIT);
      el.addEventListener("input", function () { count.textContent = el.value.length + "/" + LIMIT; });
      inputs.push(el);
      var wrap = $field((i + 1) + ". " + q, el); wrap.appendChild(count);
      panel.appendChild(wrap);
    });
    var send = $h("button", "btn primary small", "Submit application"), cancel = $h("button", "btn small", "Cancel");
    send.type = cancel.type = "button";
    var row = $h("div", "btnrow"); row.appendChild(send); row.appendChild(cancel); panel.appendChild($legalNote("Your answers are saved and read by EREMH Management."));
    panel.appendChild(row);
    var wrapEl = $h("div"); wrapEl.appendChild(panel); wrapEl.appendChild(out);
    function say(text, good) { out.textContent = ""; out.appendChild($h("div", "note" + (good ? " good" : ""), text)); }
    cancel.addEventListener("click", function () { wrapEl.remove(); openBtn.hidden = false; });
    send.addEventListener("click", function () {
      var answers = inputs.map(function (i) { return i.value.trim(); });
      if (answers.some(function (a) { return !a; })) return say("Answer every question.");
      send.disabled = cancel.disabled = true; say("Sending to the bot\u2026");
      $post("/api/applications/apply", { form_id: f.id, answers: answers }).then(function (res) {
        if (!res.ok) { send.disabled = cancel.disabled = false; return say(res.data.error || "That didn't work."); }
        $follow(res.data.id, function (status, message) {
          if (status === "done") { say(message || "Application submitted.", true); setTimeout(function () { location.reload(); }, 3500); return; }
          send.disabled = cancel.disabled = false; say(message || "That failed.");
        });
      }).catch(function () { send.disabled = cancel.disabled = false; say("Couldn't reach the website. Check your connection, and check Discord before sending again."); });
    });
    return wrapEl;
  }
})();
