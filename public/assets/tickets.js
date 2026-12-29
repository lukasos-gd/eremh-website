(function () {
  var box = document.getElementById("board");
  function show(node) { box.textContent = ""; box.appendChild(node); }
  Promise.all([$api("/api/me"), $api("/api/tickets/forms")]).then(function (all) {
    var me = all[0].data, forms = all[1].data.categories;
    if (!me.loggedIn) return show($loginBox("Log in with Discord to open a ticket."));
    var cats = Object.keys(forms);
    var select = $h("select");
    cats.forEach(function (k) { var o = $h("option", "", forms[k].label); o.value = k; select.appendChild(o); });
    var panel = $h("div", "panel"), fields = $h("div"), out = $h("div");
    panel.appendChild($field("Category", select)); panel.appendChild(fields);
    var send = $h("button", "btn primary small", "Open ticket"); send.type = "button";
    var row = $h("div", "btnrow"); row.appendChild(send); panel.appendChild($legalNote("Staff can read what you write. Never include passwords or private details."));
    panel.appendChild(row);
    var inputs = [];
    function draw() {
      fields.textContent = ""; inputs = [];
      forms[select.value].fields.forEach(function (f) {
        var el = $h(f.long ? "textarea" : "input"); if (!f.long) el.type = "text";
        el.maxLength = f.max; el.placeholder = f.hint || "";
        var wrap = $field(f.label, el), count = $h("small", "", "0/" + f.max);     // shows when a long paste was cut off
        el.addEventListener("input", function () { count.textContent = el.value.length + "/" + f.max; });
        wrap.appendChild(count); inputs.push(el); fields.appendChild(wrap);
      });
    }
    function say(text, good) { out.textContent = ""; out.appendChild($h("div", "note" + (good ? " good" : ""), text)); }
    select.addEventListener("change", draw); draw();
    send.addEventListener("click", function () {
      var answers = inputs.map(function (i) { return i.value.trim(); });
      if (answers.some(function (a) { return !a; })) return say("Fill in every box.");
      send.disabled = true; say("Sending to the bot\u2026");
      $post("/api/tickets/open", { category: select.value, answers: answers }).then(function (res) {
        if (!res.ok) { send.disabled = false; return say(res.data.error || "That didn't work."); }
        $follow(res.data.id, function (status, message) {
          send.disabled = false;
          say(message || (status === "done" ? "Your ticket is open in Discord." : "That failed."), status === "done");
          if (status === "done") inputs.forEach(function (i) { i.value = ""; });
        });
      }).catch(function () { send.disabled = false; say("Couldn't reach the website. Check your connection, and check Discord before sending again."); });
    });
    var wrapEl = $h("div"); wrapEl.appendChild(panel); wrapEl.appendChild(out); show(wrapEl);
  }).catch(function () { show($h("div", "alert", "The ticket form can't be reached right now.")); });
})();
