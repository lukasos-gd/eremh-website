// HR webhook editor: build a message, preview it, send it or edit one the webhook sent before.
(function () {
  var root = document.getElementById("hook");
  function show(node) { root.textContent = ""; var w = $h("div", "wrap"); w.appendChild(node); root.appendChild(w); }

  $api("/api/hr/webhook").then(function (res) {
    if (res.status === 401) return show($loginBox("Log in to use the webhook editor."));
    if (!res.ok) return show($h("div", "alert", res.data.error || "This page is for HR only."));
    show(editor());
  }).catch(function () { show($h("div", "alert", "The editor can't be reached right now.")); });

  function input(value, max, hint, long) {
    var el = $h(long ? "textarea" : "input"); if (!long) el.type = "text";
    el.maxLength = max; el.value = value || ""; el.placeholder = hint || ""; el.autocomplete = "off";
    return el;
  }
  function button(text, cls, fn) { var b = $h("button", "btn small " + (cls || ""), text); b.type = "button"; b.addEventListener("click", fn); return b; }

  function editor() {
    var box = $h("div", "hook-grid"), form = $h("div", "panel"), side = $h("div"), preview = $h("div", "panel hook-preview"), out = $h("div");
    var url = input("", 300, "https://discord.com/api/webhooks/…"); url.type = "password";   // it's a secret
    var messageId = input("", 200, "Message link or ID (only to load or edit)");
    var name = input("", 80, "Name shown (optional)"), avatar = input("", 2000, "https://… (optional)");
    var content = input("", 2000, "Message text", true);
    var pings = $h("input"); pings.type = "checkbox";
    var embedsBox = $h("div"), embeds = [], json = input("", 30000, "", true);

    [["Webhook URL", url], ["Message to load or edit", messageId], ["Name", name], ["Avatar URL", avatar], ["Message", content]].forEach(function (x) { form.appendChild($field(x[0], x[1])); });
    var check = $h("label", "check"); check.appendChild(pings); check.appendChild(document.createTextNode(" Allow pings (@everyone, roles, members)")); form.appendChild(check);
    form.appendChild(embedsBox);

    var actions = $h("div", "btns");
    var send = button("Send", "primary", function () { call("send"); });
    var load = button("Load", "", function () { call("load"); });
    var edit = button("Update message", "", function () { call("edit"); });
    [button("Add embed", "", function () { if (embeds.length < 10) { addEmbed({}); draw(); } }), send, load, edit].forEach(function (b) { actions.appendChild(b); });
    form.appendChild(actions);
    form.appendChild(out);

    var more = $h("details"); more.appendChild($h("summary", "", "JSON (copy or paste, Discohook style)"));
    more.appendChild(json);
    more.appendChild(button("Use this JSON", "", function () {
      try {
        var m = JSON.parse(json.value);
        if (m.messages) m = m.messages[0].data;
        fill(m); say("Loaded from JSON.", true);
      } catch (e) { say("That isn't valid JSON."); }
    }));
    form.appendChild(more);

    function addEmbed(e) {
      var set = $h("fieldset", "hook-embed"), fieldsBox = $h("div"), fields = [];
      var color = $h("input"); color.type = "color"; color.value = "#" + (typeof e.color === "number" ? e.color : 0xffdd00).toString(16).padStart(6, "0");
      var c = {
        title: input(e.title, 256), url: input(e.url, 2000, "https://…"), description: input(e.description, 4096, "", true),
        author: input(e.author && e.author.name, 256), thumbnail: input(e.thumbnail && e.thumbnail.url, 2000, "https://…"),
        image: input(e.image && e.image.url, 2000, "https://…"), footer: input(e.footer && e.footer.text, 2048)
      };
      set.appendChild($h("legend", "", "Embed"));
      set.appendChild($field("Side colour", color));
      [["Author", c.author], ["Title", c.title], ["Title link", c.url], ["Description", c.description], ["Small image URL", c.thumbnail], ["Large image URL", c.image], ["Footer", c.footer]]
        .forEach(function (x) { set.appendChild($field(x[0], x[1])); });
      set.appendChild(fieldsBox);
      function addField(f) {
        var row = $h("div", "hook-field"), n = input(f.name, 256, "Field name"), v = input(f.value, 1024, "Field text", true);
        var inline = $h("input"); inline.type = "checkbox"; inline.checked = !!f.inline;
        var item = { read: function () { return { name: n.value, value: v.value, inline: inline.checked }; } };
        var label = $h("label", "check"); label.appendChild(inline); label.appendChild(document.createTextNode(" Side by side"));
        row.appendChild($field("Field name", n)); row.appendChild($field("Field text", v)); row.appendChild(label);
        row.appendChild(button("Remove field", "", function () { fields.splice(fields.indexOf(item), 1); row.remove(); draw(); }));
        fields.push(item); fieldsBox.appendChild(row);
      }
      (e.fields || []).forEach(addField);
      var item = { read: function () {
        var o = { color: parseInt(color.value.slice(1), 16) };
        if (c.title.value) o.title = c.title.value;
        if (c.url.value) o.url = c.url.value;
        if (c.description.value) o.description = c.description.value;
        if (c.author.value) o.author = Object.assign({}, e.author, { name: c.author.value });
        if (c.footer.value) o.footer = Object.assign({}, e.footer, { text: c.footer.value });
        if (c.thumbnail.value) o.thumbnail = { url: c.thumbnail.value };
        if (c.image.value) o.image = { url: c.image.value };
        var list = fields.map(function (f) { return f.read(); });
        if (list.length) o.fields = list;
        return o;
      } };
      var btns = $h("div", "btns");
      btns.appendChild(button("Add field", "", function () { if (fields.length < 25) { addField({}); draw(); } }));
      btns.appendChild(button("Remove embed", "", function () { embeds.splice(embeds.indexOf(item), 1); set.remove(); draw(); }));
      set.appendChild(btns);
      embeds.push(item); embedsBox.appendChild(set);
    }

    function read() {
      var m = { content: content.value, embeds: embeds.map(function (e) { return e.read(); }) };
      if (name.value) m.username = name.value;
      if (avatar.value) m.avatar_url = avatar.value;
      return m;
    }
    function fill(m) {
      content.value = m.content || "";
      if (m.username !== undefined) name.value = m.username || "";
      if (m.avatar_url !== undefined) avatar.value = m.avatar_url || "";
      embeds.length = 0; embedsBox.textContent = "";
      (m.embeds || []).slice(0, 10).forEach(addEmbed);
      draw();
    }
    // images from other sites are blocked by our security rules, so the preview names them instead
    function picture(src) {
      if (/^https:\/\/(cdn\.discordapp\.com|tr\.rbxcdn\.com)\//.test(src)) { var i = $h("img"); i.src = src; i.alt = "Embed image"; return i; }
      return $h("small", "", "🖼 " + src);
    }
    function draw() {
      var m = read();
      preview.textContent = "";
      preview.appendChild($h("b", "", m.username || "Webhook"));
      if (m.content) preview.appendChild($h("div", "pre", m.content));
      m.embeds.forEach(function (e) {
        var card = $h("div", "hook-card"); card.style.borderLeftColor = "#" + e.color.toString(16).padStart(6, "0");
        if (e.author) card.appendChild($h("small", "", e.author.name));
        if (e.title) card.appendChild($h("b", "", e.title));
        if (e.description) card.appendChild($h("div", "pre", e.description));
        var grid = $h("div", "hook-fields");
        (e.fields || []).forEach(function (f) {
          var d = $h("div", f.inline ? "inline" : ""); d.appendChild($h("b", "", f.name)); d.appendChild($h("div", "pre", f.value)); grid.appendChild(d);
        });
        card.appendChild(grid);
        if (e.thumbnail) card.appendChild(picture(e.thumbnail.url));
        if (e.image) card.appendChild(picture(e.image.url));
        if (e.footer) card.appendChild($h("small", "", e.footer.text));
        preview.appendChild(card);
      });
      json.value = JSON.stringify(m, null, 2);
    }
    function say(text, good) { out.textContent = ""; out.appendChild($h("div", "note" + (good ? " good" : ""), text)); }
    function call(action) {
      if (!url.value.trim()) return say("Paste the webhook URL first.");
      if (action === "send" && pings.checked && !window.confirm("Pings are on. Send it?")) return;
      if (action === "edit" && !window.confirm("Replace that message with this one?")) return;
      var body = { action: action, url: url.value, messageId: messageId.value };
      if (action !== "load") { body.message = read(); body.pings = pings.checked; }
      send.disabled = load.disabled = edit.disabled = true; say("Talking to Discord…");
      $post("/api/hr/webhook", body).then(function (res) {
        send.disabled = load.disabled = edit.disabled = false;
        if (!res.ok) return say(res.data.error || "That didn't work.");
        if (action === "load") { fill(res.data.message); return say("Message loaded.", true); }
        messageId.value = res.data.messageId || messageId.value;
        say(action === "send" ? "Sent." : "Message updated.", true);
      }).catch(function () { send.disabled = load.disabled = edit.disabled = false; say("Couldn't reach the website. Check the channel before sending again."); });
    }

    form.addEventListener("input", function (ev) { if (ev.target !== json) draw(); });
    side.appendChild($h("h2", "", "Preview")); side.appendChild(preview);
    box.appendChild(form); box.appendChild(side);
    draw();
    return box;
  }
})();
