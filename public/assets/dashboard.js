(function () {
  var box = document.getElementById("dashboard");
  var errors = {
    denied: "You cancelled the login.",
    not_member: "You need to be a member of our Discord server to log in.",
    failed: "Login failed. Please try again."
  };
  var err = new URLSearchParams(location.search).get("error");

  function show(node) { box.textContent = ""; box.className = ""; box.appendChild(node); }

  $api("/api/me").then(function (res) {
    var me = res.data;
    if (!me.loggedIn) {
      var wrap = $h("div");
      if (err && errors[err]) wrap.appendChild($h("div", "alert", errors[err]));
      wrap.appendChild($loginBox("Log in with Discord to see your balance and the leaderboard. We only read your name, avatar and roles in our server."));
      return show(wrap);
    }
    var wrap = $h("div", "panel");
    var prof = $h("div", "profile");
    var img = $h("img", "avatar"); img.src = me.user.avatar; img.alt = ""; img.width = 68; img.height = 68;
    var title = $h("h2", "", me.user.name);
    if (me.staff) title.appendChild($h("span", "badge-staff", "Staff"));
    prof.appendChild(img); prof.appendChild(title);
    wrap.appendChild(prof);

    if (me.balance) {
      var tiles = $h("div", "tiles");
      [["Wallet", $fmt.money(me.balance.wallet)], ["Bank", $fmt.money(me.balance.bank)],
       ["Total", $fmt.money(me.balance.total)], ["Rank", "#" + me.balance.rank]].forEach(function (t) {
        var d = $h("div", "tile"); d.appendChild($h("b", "", t[1])); d.appendChild($h("span", "", t[0])); tiles.appendChild(d);
      });
      wrap.appendChild(tiles);
      wrap.appendChild($h("p", "", "Balances update every few minutes. Last update: " + $fmt.date(me.balance.updatedAt) + "."));
    } else {
      wrap.appendChild($h("p", "", "No balance yet. Use !work in our Discord server and it shows up here within a few minutes."));
    }

    var btns = $h("div", "btns");
    var lb = $h("a", "btn small", "Leaderboard"); lb.href = "leaderboard.html"; btns.appendChild(lb);
    if (me.staff) { var st = $h("a", "btn small primary", "Staff area"); st.href = "staff.html"; btns.appendChild(st); }
    var out = $h("button", "btn small", "Log out"); out.type = "button";
    out.addEventListener("click", function () {
      $api("/api/auth/logout", { method: "POST" }).then(function () { location.reload(); });
    });
    btns.appendChild(out);
    wrap.appendChild(btns);
    show(wrap);
  }).catch(function () {
    show($h("div", "alert", "The dashboard can't be reached right now. If you opened this file from your computer, it only works once the site is online."));
  });
})();
