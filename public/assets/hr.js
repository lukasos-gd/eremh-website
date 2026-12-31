(function () {
  var root = document.getElementById("hr");
  function show(node) { root.textContent = ""; root.appendChild(node); }
  var STATUS = { pending: ["warn", "Pending"], accepted: ["ok", "Accepted"], denied: ["ban", "Denied"] };

  $api("/api/me").then(function (res) {
    var me = res.data;
    if (!me.loggedIn) return show($loginBox("Log in with Discord to open the HR area."));
    if (!me.hr) return show($h("div", "alert", "This area is for HR only. If you just got the role, log out of the dashboard and log in again."));
    build();
  }).catch(function () { show($h("div", "alert", "The HR area can't be reached right now.")); });

  // sends something to the bot and waits for its answer: done(true|false, message)
  function send(path, body, say, done) {
    say("Sent to the bot\u2026");
    $post(path, body).then(function (res) {
      if (!res.ok) return done(false, res.data.error || "That didn't work.");
      $follow(res.data.id, function (status, message) { done(status === "done", message || (status === "done" ? "Done." : "That failed.")); });
    }).catch(function () { done(false, "Couldn't reach the website."); });
  }
  function noter(el) { return function (text, good) { el.textContent = ""; if (text) el.appendChild($h("div", "note" + (good ? " good" : ""), text)); }; }

  function build() {
    var defs = [["apps", "Applications"], ["add", "Add application"], ["forms", "Forms"], ["hook", "Webhook editor"]];
    var tabs = $h("div", "tabs"), wrap = $h("div"), panes = {}, buttons = {};
    wrap.appendChild(tabs); wrap.appendChild($h("div", "sp40"));
    defs.forEach(function (d) {
      var b = $h("button", "tab", d[1]); b.type = "button"; tabs.appendChild(b); buttons[d[0]] = b;
      panes[d[0]] = $h("div"); wrap.appendChild(panes[d[0]]);
      b.addEventListener("click", function () { pick(d[0]); });
    });
    show(wrap);
    var loaders = { apps: buildApps, add: buildAdd, forms: buildForms, hook: window.$webhookEditor };
    function pick(which) {
      defs.forEach(function (d) { buttons[d[0]].setAttribute("aria-pressed", d[0] === which); panes[d[0]].hidden = d[0] !== which; });
      if (!panes[which].dataset.loaded) { panes[which].dataset.loaded = "1"; loaders[which](panes[which]); }
      else if (panes[which].refresh) panes[which].refresh();
    }
    pick("apps");
  }

  // ---------- applications ----------
  function buildApps(pane) {
    var filter = $h("select");
    [["pending", "Waiting for review"], ["accepted", "Accepted"], ["denied", "Denied"], ["all", "All"]].forEach(function (o) { var op = $h("option", "", o[1]); op.value = o[0]; filter.appendChild(op); });
    var note = $h("div"), list = $h("div"), say = noter(note);
    pane.appendChild($field("Show", filter)); pane.appendChild(note); pane.appendChild(list);
    pane.appendChild($h("p", "meta", "Decided applications stay here for 7 days. Decisions made in Discord show up here too."));
    function load() {
      $api("/api/hr/applications").then(function (res) {
        list.textContent = "";
        if (!res.ok) return list.appendChild($h("div", "alert", res.data.error || "Couldn't load the applications."));
        var rows = res.data.applications.filter(function (a) { return filter.value === "all" || a.status === filter.value; });
        if (!rows.length) return list.appendChild($h("p", "empty", "Nothing here."));
        rows.forEach(function (a) { list.appendChild(row(a)); });
      }).catch(function () { list.textContent = ""; list.appendChild($h("div", "alert", "Couldn't load the applications.")); });
    }
    function row(a) {
      var r = $h("div", "app-row"), left = $h("div");
      left.appendChild($h("b", "", a.user_name + " \u2013 " + a.form_title + " #" + a.id));
      left.appendChild($h("div", "meta", "sent " + $fmt.date(a.submitted_at) + " \u00b7 " + ({ web: "from the website", manual: "added by HR", discord: "from Discord" }[a.source] || a.source) + (a.decided_by ? " \u00b7 decided by " + a.decided_by : "")));
      var st = STATUS[a.status] || ["other", a.status];
      var right = $h("div", "btnrow"); right.appendChild($h("div", "stamp " + st[0], st[1]));
      var b = $h("button", "btn small", "Open"); b.type = "button"; right.appendChild(b);
      r.appendChild(left); r.appendChild(right);
      var detail = null;
      b.addEventListener("click", function () {
        if (detail) { detail.remove(); detail = null; b.textContent = "Open"; return; }
        b.textContent = "Close"; detail = $h("div", "panel"); r.appendChild(detail); detail.textContent = "Loading\u2026";
        $api("/api/hr/applications?id=" + a.id).then(function (res) {
          detail.textContent = "";
          if (!res.ok) return detail.appendChild($h("div", "note", res.data.error || "Couldn't load it."));
          fill(detail, res.data.application);
        }).catch(function () { detail.textContent = "Couldn't load it."; });
      });
      return r;
    }
    function fill(detail, a) {
      detail.appendChild($h("p", "", "Applicant: " + a.user_name + " (Discord ID " + a.user_id + ")"));
      a.answers.forEach(function (x) { var q = $h("div", "qa"); q.appendChild($h("b", "", x.q)); q.appendChild($h("div", "", x.a)); detail.appendChild(q); });
      if (a.status !== "pending") {
        detail.appendChild($h("p", "pre", (a.status === "accepted" ? "Accepted" : "Denied") + (a.decided_by ? " by " + a.decided_by : "") + ". Reason: " + (a.reason || "\u2014")));
        return;
      }
      var why = $h("textarea"); why.maxLength = 1000; why.placeholder = "Reason (the applicant gets it in their DMs)";
      detail.appendChild($field("Reason", why));
      var yes = $h("button", "btn primary small", "Accept"), no = $h("button", "btn small", "Deny"); yes.type = no.type = "button";
      var rw = $h("div", "btnrow"); rw.appendChild(yes); rw.appendChild(no); detail.appendChild(rw);
      function decide(status) {
        if (!why.value.trim()) return say("Write a reason first.");
        yes.disabled = no.disabled = true;
        send("/api/hr/decide", { id: a.id, status: status, reason: why.value }, say, function (ok, message) {
          say(message, ok); if (ok) load(); else yes.disabled = no.disabled = false;
        });
      }
      yes.addEventListener("click", function () { decide("accepted"); });
      no.addEventListener("click", function () { decide("denied"); });
    }
    filter.addEventListener("change", load);
    pane.refresh = load;
    load();
  }

  // ---------- add an application for someone ----------
  function buildAdd(pane) {
    var forms = [], form = $h("select"), user = $h("input"), fields = $h("div"), note = $h("div"), say = noter(note), inputs = [];
    user.type = "text"; user.inputMode = "numeric"; user.maxLength = 25; user.placeholder = "Discord user ID (numbers)";
    pane.appendChild($h("p", "", "Add an application for someone, for example one you received somewhere else. It goes to the review list like any other, and the person must be in the Discord server."));
    var panel = $h("div", "panel");
    panel.appendChild($field("Application", form)); panel.appendChild($field("Applicant's Discord user ID", user)); panel.appendChild(fields);
    var go = $h("button", "btn primary small", "Add application"); go.type = "button";
    var r = $h("div", "btnrow"); r.appendChild(go); panel.appendChild(r);
    pane.appendChild(panel); pane.appendChild(note);
    function draw() {
      fields.textContent = ""; inputs = [];
      var f = forms[form.selectedIndex]; if (!f) return;
      f.questions.forEach(function (q, i) {
        var el = $h("textarea"); el.maxLength = 1000; el.rows = 2; inputs.push(el);
        fields.appendChild($field((i + 1) + ". " + q, el));
      });
    }
    function load() {
      $api("/api/hr/forms").then(function (res) {
        if (!res.ok) return say(res.data.error || "Couldn't load the forms.");
        forms = res.data.forms; form.textContent = "";
        forms.forEach(function (f) { var o = $h("option", "", f.title); o.value = f.id; form.appendChild(o); });
        draw();
      }).catch(function () { say("Couldn't load the forms."); });
    }
    form.addEventListener("change", draw);
    go.addEventListener("click", function () {
      if (!/^\d{5,25}$/.test(user.value.trim())) return say("Type the applicant's Discord user ID (numbers only).");
      var answers = inputs.map(function (i) { return i.value.trim(); });
      if (!answers.some(Boolean)) return say("Fill in at least one answer.");
      go.disabled = true;
      send("/api/hr/add", { form_id: forms[form.selectedIndex].id, user_id: user.value.trim(), answers: answers }, say, function (ok, message) {
        go.disabled = false; say(message, ok);
        if (ok) { user.value = ""; inputs.forEach(function (i) { i.value = ""; }); }
      });
    });
    load();
  }

  // ---------- forms ----------
  function buildForms(pane) {
    var note = $h("div"), say = noter(note), list = $h("div"), editor = $h("div");
    pane.appendChild($h("p", "", "The moderator application is built in: you can open or close it. Make other forms here and members apply for them on the Apply page."));
    var mk = $h("button", "btn primary small", "New form"); mk.type = "button";
    var top = $h("div", "btnrow"); top.appendChild(mk);
    pane.appendChild(top); pane.appendChild(note); pane.appendChild(editor); pane.appendChild(list);
    function load() {
      $api("/api/hr/forms").then(function (res) {
        list.textContent = "";
        if (!res.ok) return list.appendChild($h("div", "alert", res.data.error || "Couldn't load the forms."));
        res.data.forms.forEach(function (f) { list.appendChild(row(f)); });
      }).catch(function () { list.textContent = ""; list.appendChild($h("div", "alert", "Couldn't load the forms.")); });
    }
    function row(f) {
      var r = $h("div", "app-row"), left = $h("div");
      left.appendChild($h("b", "", f.title + (f.builtin ? " (built in)" : "")));
      left.appendChild($h("div", "meta", f.questions.length + " questions \u00b7 " + (f.open ? "open" : "closed") + (f.accept_role_id ? " \u00b7 gives role " + f.accept_role_id : "")));
      var right = $h("div", "btnrow");
      var tog = $h("button", "btn small", f.open ? "Close" : "Open"); tog.type = "button"; right.appendChild(tog);
      tog.addEventListener("click", function () {
        tog.disabled = true;
        send("/api/hr/forms", { action: "open", id: f.id, open: !f.open }, say, function (ok, message) { say(message, ok); load(); });
      });
      var post = $h("button", "btn small", "Post to Discord"); post.type = "button"; right.appendChild(post);
      post.addEventListener("click", function () { card(f); });
      if (!f.builtin) {
        var ed = $h("button", "btn small", "Edit"), del = $h("button", "btn small", "Delete"); ed.type = del.type = "button";
        right.appendChild(ed); right.appendChild(del);
        ed.addEventListener("click", function () { edit(f); });
        del.addEventListener("click", function () {
          if (!confirm('Delete "' + f.title + '"?')) return;
          del.disabled = true;
          send("/api/hr/forms", { action: "delete", id: f.id }, say, function (ok, message) { say(message, ok); load(); });
        });
      }
      r.appendChild(left); r.appendChild(right);
      return r;
    }
    function card(f) {
      editor.textContent = "";
      var channel = $h("input"); channel.type = "text"; channel.inputMode = "numeric"; channel.maxLength = 25; channel.placeholder = "Channel ID";
      var color = $h("input"); color.type = "color"; color.value = "#ffdd00";
      var panel = $h("div", "panel hook-grid-one");
      panel.appendChild($h("b", "", "Post \"" + f.title + "\" to Discord"));
      panel.appendChild($field("Channel ID", channel)); panel.appendChild($field("Side colour", color));
      var go = $h("button", "btn primary small", "Post"), cancel = $h("button", "btn small", "Cancel"); go.type = cancel.type = "button";
      var rw = $h("div", "btnrow"); rw.appendChild(go); rw.appendChild(cancel); panel.appendChild(rw);
      editor.appendChild(panel);
      cancel.addEventListener("click", function () { editor.textContent = ""; });
      go.addEventListener("click", function () {
        if (!/^\d{15,22}$/.test(channel.value.trim())) return say("Paste the channel ID (numbers only).");
        go.disabled = true;
        send("/api/hr/forms", { action: "post", id: f.id, channel_id: channel.value.trim(), color: color.value }, say, function (ok, message) {
          say(message, ok); go.disabled = false; if (ok) editor.textContent = "";
        });
      });
    }
    function edit(f) {
      editor.textContent = "";
      var title = $h("input"); title.type = "text"; title.maxLength = 80; title.value = f ? f.title : "";
      var desc = $h("textarea"); desc.maxLength = 1000; desc.value = f ? f.description : ""; desc.placeholder = "Requirements or a short intro (optional)";
      var qs = $h("textarea"); qs.rows = 8; qs.placeholder = "One question per line (1 to 25)"; qs.value = f ? f.questions.join("\n") : "";
      var role = $h("input"); role.type = "text"; role.inputMode = "numeric"; role.maxLength = 25; role.placeholder = "Role ID to give when accepted (optional)"; role.value = f && f.accept_role_id ? f.accept_role_id : "";
      var needs = $h("input"); needs.type = "text"; needs.maxLength = 250; needs.placeholder = "Role IDs, separated by commas (optional)"; needs.value = f ? (f.required_role_ids || []).join(", ") : "";
      var open = $h("select"); [["1", "Open (members can apply)"], ["0", "Closed"]].forEach(function (o) { var op = $h("option", "", o[1]); op.value = o[0]; open.appendChild(op); });
      open.value = !f || f.open ? "1" : "0";
      var panel = $h("div", "panel");
      panel.appendChild($h("b", "", f ? "Edit form" : "New form"));
      panel.appendChild($field("Title", title)); panel.appendChild($field("Description", desc)); panel.appendChild($field("Questions", qs));
      panel.appendChild($field("Roles needed to apply (all of them)", needs)); panel.appendChild($field("Role when accepted", role)); panel.appendChild($field("Status", open));
      var save = $h("button", "btn primary small", "Save form"), cancel = $h("button", "btn small", "Cancel"); save.type = cancel.type = "button";
      var rw = $h("div", "btnrow"); rw.appendChild(save); rw.appendChild(cancel); panel.appendChild(rw);
      editor.appendChild(panel);
      cancel.addEventListener("click", function () { editor.textContent = ""; });
      save.addEventListener("click", function () {
        var questions = qs.value.split("\n").map(function (q) { return q.trim(); }).filter(Boolean);
        if (!title.value.trim()) return say("Give the form a title.");
        if (!questions.length || questions.length > 25) return say("A form needs 1 to 25 questions, one per line.");
        save.disabled = true;
        send("/api/hr/forms", { action: "save", id: f ? f.id : null, title: title.value, description: desc.value, questions: questions, accept_role_id: role.value.trim(), required_role_ids: needs.value.split(/[\s,]+/).filter(Boolean), open: open.value === "1" }, say, function (ok, message) {
          say(message, ok); save.disabled = false; if (ok) { editor.textContent = ""; load(); }
        });
      });
    }
    mk.addEventListener("click", function () { edit(null); });
    pane.refresh = load;
    load();
  }
})();
