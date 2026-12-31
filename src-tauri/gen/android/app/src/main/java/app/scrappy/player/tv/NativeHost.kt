package app.scrappy.player.tv

import android.app.Activity
import android.content.Context
import android.content.SharedPreferences
import android.os.SystemClock
import android.util.Log
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Scrappy Native with the web part off: everything the page used to do for the native screens, in
 * the app's own code. The way back between screens, saved settings, Who's watching, Settings,
 * playing, updates, search, the little messages. Used by NativeActivity (no web view, no Rust).
 *
 * Saved settings live in SharedPreferences "scrappy_prefs" under the page's own keys (the hybrid
 * build copied the page's saved values there, see tvnative.js), so nothing anyone chose is lost.
 */
class NativeHost(private val act: Activity, private val root: FrameLayout) : Host {
  companion object {
    const val PREFS = "scrappy_prefs"
    private const val NATIVE = "scrappy_native"
    private const val TAG = "ScrappyNative"
  }

  private val prefs: SharedPreferences = act.getSharedPreferences(PREFS, 0)
  private val nprefs: SharedPreferences get() = act.getSharedPreferences(NATIVE, 0)
  private val cfgFile get() = File(act.dataDir, "config.json")

  val view: TvView
  val player: PlayerUi
  private val toasts = ToastView(act)

  init {
    Rail.musicBooks = false
    importOnce()
    view = TvView(act, this)
    player = PlayerUi(act, object : PlayerHost {
      override fun act(action: String, value: String) = core.act(action, value)
      override fun there() = core.someoneThere()
      override fun clock(): DoubleArray? {
        val p = app.scrappy.player.Exo.current ?: return null
        val d = p.duration
        return doubleArrayOf(p.currentPosition / 1000.0, if (d == androidx.media3.common.C.TIME_UNSET || d < 0) 0.0 else d / 1000.0,
          if (p.playWhenReady) 0.0 else 1.0, if (p.playbackState == androidx.media3.common.Player.STATE_BUFFERING) 1.0 else 0.0)
      }
      override fun log(msg: String) { Log.i(TAG, msg) }
    })
    val lp = { FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT) }
    root.addView(view, lp()); root.addView(player, lp()); root.addView(toasts, lp())
    player.visibility = View.GONE
    if (android.os.Build.VERSION.SDK_INT >= 26) view.defaultFocusHighlightEnabled = false
    view.isFocusable = true; view.isFocusableInTouchMode = true
    view.home().setPrefs(homePrefs())
    view.home().onGenreLib = { id -> setLocal("genreLib", id) }
  }

  /** Values the page kept that the app now reads itself: copied once from the hybrid build's handover and the player's own store. */
  private fun importOnce() {
    if (prefs.getBoolean("__imported", false)) return
    val e = prefs.edit()
    // The player's remembered choices and settings (newest, kept by the app since stage 3) win over the page's copies.
    for ((k, v) in act.getSharedPreferences("scrappy_player", 0).all) if (v is String) e.putString(k, v)
    e.putBoolean("__imported", true).apply()
  }

  // ---------------- saved settings ----------------
  fun pref(key: String): String = prefs.getString(key, null) ?: SettingsModel.DEFAULTS[key] ?: ""
  private fun homePrefs(): JSONObject {
    val sorts = JSONObject()
    for ((k, v) in prefs.all) if (k.startsWith("sort:") && v is String) sorts.put(k, v)
    return JSONObject().put("homeRows", prefs.getString("homeRows:tv", "") ?: "").put("heroMode", pref("heroMode"))
      .put("genreLib", prefs.getString("genreLib", "") ?: "").put("sorts", sorts)
  }
  override fun local(key: String, done: (String?) -> Unit) { done(prefs.getString(key, null)) }
  override fun setLocal(key: String, value: String) { prefs.edit().putString(key, value).apply() }
  override fun saveSort(key: String, i: Int) { setLocal(key, i.toString()); view.home().setPrefs(homePrefs()) }
  override fun saveHomeRows(json: String) {
    if (json.isEmpty()) prefs.edit().remove("homeRows:tv").apply() else setLocal("homeRows:tv", json)
    view.home().setPrefs(homePrefs())
  }

  // ---------------- the way back ----------------
  /** The screens you came through, newest last (the page's history did this before). */
  private val stack = ArrayList<String>()
  private val cur get() = stack.lastOrNull() ?: "#/home"
  private fun show(hash: String): Boolean {
    if (core.open) core.exit()
    val ok = view.route(hash)
    if (ok) apply()
    return ok
  }
  override fun go(hash: String) {
    if (hash.substringBefore('?') == cur.substringBefore('?') && stack.isNotEmpty()) { show(hash); return }
    if (!view.isNative(hash)) { toast("That isn't on the TV yet.", false); return }
    stack.add(hash)
    if (!show(hash)) { stack.removeAt(stack.size - 1); toast("That isn't on the TV yet.", false) }
  }
  override fun replace(hash: String, go: Boolean) {
    if (stack.isEmpty()) stack.add(hash) else stack[stack.size - 1] = hash
    view.routeHash = hash
    if (go) show(hash)
  }
  /** The page asked for turned out not to be a film or show page: step back and say so. */
  override fun reroute() {
    if (stack.size > 1) stack.removeAt(stack.size - 1)
    show(cur)
    toast("That isn't on the TV yet.", false)
  }
  /** Back with nothing open on the screen. Side bar screens go straight Home; deeper ones step back one. */
  override fun back() {
    val h = cur.substringBefore('?')
    if (stack.size <= 1 && (h == "#/home" || h == "#/login" || h == "")) { act.moveTaskToBack(true); return }
    val p = h.split('/')
    if (Regex("^#/(genres|favorites|search|settings|stats)\\b").containsMatchIn(h) || (p.size == 3 && p[1] == "library")) {
      stack.clear(); stack.add("#/home"); show("#/home"); return
    }
    stack.removeAt(stack.size - 1)
    if (stack.isEmpty()) stack.add("#/home")
    show(cur)
  }
  fun start() {
    Net.reload()
    val people = savedPeople()
    if (!Net.session.ok && people == null) { stack.clear(); stack.add("#/login"); show("#/login"); return }
    stack.clear(); stack.add("#/home"); show("#/home")
    // Closed by itself while out of sight (stopped()): come back where you were, without asking who's watching.
    val quiet = nprefs.getLong("quiet_until", 0L) > System.currentTimeMillis()
    nprefs.edit().remove("quiet_until").apply()
    // The whole way you came (Home > Movies > a film), so Back and the side bar behave as before.
    val back = if (quiet) nprefs.getString("quiet_screen", null)?.split("\n").orEmpty() else emptyList()
    if (people != null && !quiet) view.who.show(people)
    for (h in back) if (h.isNotEmpty() && h != "#/home" && view.isNative(h)) go(h)
    // A newer build is looked for once things have settled.
    Net.main.postDelayed({ updater.check(false) }, 6000) // the same as with the page: the update prompt shows when one is ready
  }

  // ---------------- what is on screen ----------------
  private fun apply() {
    val playing = core.open
    view.visibility = if (playing) View.GONE else View.VISIBLE
    // A video starting never shows the keyboard from a search left open.
    if (playing) box?.let { b ->
      if (b.hasFocus()) (act.getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).hideSoftInputFromWindow(b.windowToken, 0)
      b.isFocusable = false; b.isFocusableInTouchMode = false; b.clearFocus()
    }
    if (!playing && !view.isFocused) view.requestFocus()
    view.invalidate()
  }
  /** The remote, from NativeActivity. */
  fun key(e: KeyEvent): Boolean {
    if (core.open && player.open && player.onKey(e)) return true
    if (!core.open) return view.onKey(e)
    return false
  }
  private val idlePlayer = Runnable { if (!core.open) try { app.scrappy.player.Exo.of(act).releaseIfIdle() } catch (_: Throwable) {} }
  /** The player took this Back on its press (its release must not step back again). */
  fun backOnDown() = core.open && player.open
  /** Left the app (Home button, another app): a playing video pauses, as a TV app should. */
  fun stopped() { if (core.open && !core.paused) core.act("pause") }
  /** Scrappy is about to close itself while out of sight (NativeActivity): the next start comes back here. */
  fun closingQuietly() {
    nprefs.edit().putLong("quiet_until", System.currentTimeMillis() + 6L * 3600 * 1000).putString("quiet_screen", stack.joinToString("\n")).commit()
  }
  val playing get() = core.open
  fun destroy() {
    try { if (core.open) core.exit() } catch (_: Throwable) {}
    try { app.scrappy.player.Exo.current?.let { app.scrappy.player.Exo.of(act).release() } } catch (_: Throwable) {}
  }
  fun trim(level: Int) {
    Img.trim(level)
    if (level >= android.content.ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN && !core.open) {
      try { app.scrappy.player.Exo.of(act).releaseIfIdle() } catch (_: Throwable) {}
      view.trim()
      Net.main.postDelayed({ Runtime.getRuntime().gc() }, 800)
    }
  }

  override fun toast(msg: String, error: Boolean) { act.runOnUiThread { toasts.show(msg, error) } }
  override fun changed() { view.stale() }
  override fun log(msg: String) { Log.i(TAG, msg) }
  override fun firstFrame() { try { act.window.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(Ui.BG)) } catch (_: Throwable) {} }
  override fun pick(title: String, options: List<String>, cur: Int, done: (Int) -> Unit) = view.menu.pick(title, options, cur, done)
  override fun hold(id: String, inResume: Boolean) = view.menu.hold(id, inResume)
  override fun editHome(rowsJson: String) = view.home().openEdit()

  // ---------------- playing ----------------
  private val playerWork = java.util.concurrent.Executors.newFixedThreadPool(2)
  private val exo get() = app.scrappy.player.Exo.of(act)
  val core: PlayerCore = PlayerCore(object : PlayerCore.Io {
    override val server get() = Net.session.server
    override val userId get() = Net.session.userId
    override val token get() = Net.session.token
    override val deviceId: String get() = try { JSONObject(cfgFile.readText()).optString("deviceId") } catch (e: Exception) { "" }
    override fun get(path: String): Any = Net.getNow(path, false)
    override fun post(path: String, body: JSONObject?): Any? = Net.post(path, body?.toString())
    override fun pref(key: String): String = this@NativeHost.pref(key).let { if (key == "stillWatching" && it.isEmpty()) "3" else it }
    override fun load(key: String): String? = prefs.getString(key, null)
    override fun save(key: String, value: String) { setLocal(key, value) }
    override fun bg(work: () -> Unit) { playerWork.execute { try { work() } catch (e: Throwable) { Log.e(TAG, "player work", e) } } }
    override fun ui(work: () -> Unit) { act.runOnUiThread(work) }
    override fun later(ms: Long, work: () -> Unit): () -> Unit { val r = Runnable { work() }; Net.main.postDelayed(r, ms); return { Net.main.removeCallbacks(r) } }
    override fun now() = SystemClock.elapsedRealtime()
    override fun push(snap: JSONObject) {
      val was = player.open
      player.state(snap)
      if (player.open != was) { if (player.open) Img.trimForPlayback(); apply() }
    }
    override fun toast(msg: String, error: Boolean) = this@NativeHost.toast(msg, error)
    override fun closed() {
      view.stale(); apply()
      // The video player keeps the TV's decoders and its buffers until it is let go: let go of it
      // once nobody has started another video for a little while (the next one builds a new one).
      Net.main.removeCallbacks(idlePlayer); Net.main.postDelayed(idlePlayer, 20_000)
    }
    override fun soundThrough(on: Boolean) { app.scrappy.player.PlayerLog.passthrough = on }
    override fun details(): String = app.scrappy.player.PlayerLog.text()
    override fun log(msg: String) { Log.i(TAG, "player: $msg") }
  }, object : PlayerCore.Engine {
    override fun open(url: String, start: Double, subs: JSONArray, small: Boolean): Int = exo.open(url, start, subs, small)
    override fun control(what: String, a: JSONObject) = exo.control(what, a)
    override fun state(): JSONObject = exo.state()
    override fun caps(): JSONObject = exo.caps()
  })

  override fun play(id: String) = playFrom(id, false)
  override fun playSeries(id: String) = playSeriesFrom(id, false)
  override fun playFrom(id: String, fromStart: Boolean) { act.runOnUiThread { core.start(id, fromStart) } }
  override fun playQueue(ids: List<String>) { act.runOnUiThread { core.playQueue(ids) } }
  /** Play on a show: the episode you are part-way through, else the next one, else the first (the page's seriesTarget). */
  override fun playSeriesFrom(id: String, fromStart: Boolean) = playerWork.execute {
    fun one(path: String): JSONObject? = try { Net.items(Net.getNow(path, false)).firstOrNull() } catch (_: Throwable) { null }
    val sid = Card.enc(id)
    val first = try { Net.items(Net.getNow("/Shows/$sid/Episodes?UserId={userId}&Limit=40", false)).let { all -> all.firstOrNull { it.optInt("ParentIndexNumber", -1) != 0 } ?: all.firstOrNull() } } catch (_: Throwable) { null }
    val ep = if (fromStart) first else
      one("/Users/{userId}/Items/Resume?ParentId=$sid&Recursive=true&MediaTypes=Video&Limit=1")
        ?: one("/Shows/NextUp?SeriesId=$sid&UserId={userId}&Limit=1")?.takeIf { it.optString("Id") != first?.optString("Id") }
        ?: first
    act.runOnUiThread {
      if (ep != null) core.start(ep.optString("Id"), fromStart)
      else if (!fromStart) toast("No episodes to play yet.", true)
    }
  }

  // ---------------- quick menu actions ----------------
  override fun holdAct(id: String, act: String) = Net.bg {
    val said = try {
      val at = "/Users/{userId}/Items/" + Card.enc(id)
      val it = Net.getNow(at) as JSONObject
      val name = it.optString("Name"); val ud = it.optJSONObject("UserData") ?: JSONObject()
      when (act) {
        "fav" -> {
          val on = !ud.optBoolean("IsFavorite")
          Net.send(if (on) "POST" else "DELETE", "/Users/{userId}/FavoriteItems/" + Card.enc(id), null)
          if (on) "Added $name to Favorites" else "Removed $name from Favorites"
        }
        "played" -> {
          val on = !ud.optBoolean("Played")
          Net.send(if (on) "POST" else "DELETE", "/Users/{userId}/PlayedItems/" + Card.enc(id), null)
          if (on && ud.optLong("PlaybackPositionTicks") > 0 && it.optString("Type") in Card.PLAYABLE) try {
            val u = (Net.getNow(at) as? JSONObject)?.optJSONObject("UserData")
            if (u != null && u.optLong("PlaybackPositionTicks") > 0) Net.send("POST", "$at/UserData", JSONObject().put("PlaybackPositionTicks", 0).put("Played", true).put("IsFavorite", u.optBoolean("IsFavorite")).toString())
          } catch (_: Throwable) {}
          if (on) "Marked $name as watched" else "Marked $name as unwatched"
        }
        "unresume" -> {
          try { Net.send("POST", "$at/HideFromResume?Hide=true", null) }
          catch (_: Throwable) { Net.send("POST", "$at/UserData", JSONObject().put("PlaybackPositionTicks", 0).toString()) }
          "Removed $name from Continue Watching"
        }
        else -> null
      }
    } catch (e: Throwable) { Net.main.post { toast("Couldn't reach the server. Try again.", true) }; null }
    if (said != null) Net.main.post { toast(said, false); changed() }
  }

  // ---------------- search, stats, subtitles ----------------
  private val finder = Finder { path -> Net.getNow(path, false) as? JSONObject }
  override fun search(text: String, done: (JSONObject?) -> Unit) = Net.bg {
    val r = if (!Net.session.ok) JSONObject().put("failed", JSONArray()).put("sections", JSONArray())
      else try { finder.search(text) } catch (e: Throwable) { JSONObject().put("failed", JSONArray().put("Emby")).put("sections", JSONArray()) }
    Net.main.post { done(r) }
  }
  override fun stats(done: (JSONObject?) -> Unit) = Net.bg {
    val f = File(act.cacheDir, "native-meta/stats-" + Net.session.key.hashCode() + ".json")
    val saved = try { if (f.exists()) f.readText() else null } catch (_: Throwable) { null }
    val was = saved?.let { try { JSONObject(it) } catch (_: Throwable) { null } }
    if (was != null) Net.main.post { done(was) }
    val r = try { StatsModel.load { path -> Net.getNow(path, false) as? JSONObject } } catch (e: Throwable) {
      if (was == null) Net.main.post { done(JSONObject().put("err", "Couldn't reach the server. Try again.")) }
      return@bg
    }
    val txt = r.toString()
    if (was != null && txt == saved) return@bg
    try { f.parentFile?.mkdirs(); f.writeText(txt) } catch (_: Throwable) {}
    Net.main.post { done(r) }
  }
  private val subsEdit by lazy { SubsEdit(view, object : SubsEdit.Io {
    override fun lang(): String = prefs.getString("subSearchLang", null) ?: "eng"
    override fun setLang(code: String) = setLocal("subSearchLang", code)
    override fun toast(msg: String, error: Boolean) = this@NativeHost.toast(msg, error)
    override fun changed() = this@NativeHost.changed()
  }) }
  override fun subtitles(id: String) = subsEdit.open(id)

  // ---------------- updates ----------------
  private val updater = Updater(object : Updater.Io {
    override val base = "https://github.com/FilipinioPapi/Scrappy/releases/download/" + app.scrappy.player.BuildConfig.TV_CHANNEL
    override val current: String = try { act.packageManager.getPackageInfo(act.packageName, 0).versionName ?: "0" } catch (e: Exception) { "0" }
    override val cacheDir: File get() = act.cacheDir
    override fun ui(work: () -> Unit) { act.runOnUiThread(work) }
    override fun card(o: JSONObject) { view.upd.onClosed = { view.invalidate() }; view.upd.show(o); view.invalidate() }
    override fun toast(msg: String, bad: Boolean) = this@NativeHost.toast(msg, bad)
    override fun playing() = core.open
    override fun install(apk: File) {
      val uri = androidx.core.content.FileProvider.getUriForFile(act, act.packageName + ".fileprovider", apk)
      act.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
        .addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION or android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  })
  override fun updAct(act: String) = updater.act(act)

  // ---------------- Settings ----------------
  private val settings = SettingsModel(object : SettingsModel.Io {
    override fun pref(key: String) = this@NativeHost.pref(key)
    override fun setPref(key: String, value: String) {
      setLocal(key, value)
      if (key == "heroMode") view.home().setPrefs(homePrefs())
    }
    override fun keys(): Set<String> = prefs.all.keys
    override fun remove(key: String) { prefs.edit().remove(key).apply() }
    override val version: String = try { act.packageManager.getPackageInfo(act.packageName, 0).versionName ?: "" } catch (e: Exception) { "" }
    override fun emby(): Pair<String, String>? { val s = Store.load(cfgFile); return if (s.embyIn) s["userName"] to s["serverName"] else null }
    override fun cacheBytes(): Long = Img.diskBytes()
    override fun clearCache() { Img.clearDisk() }
    override fun trimCache(maxMb: Int) { Img.trimDisk(maxMb.toLong() * 1024 * 1024) }
    override fun go(hash: String) = this@NativeHost.go(hash)
    override fun signOut(done: () -> Unit) = Net.bg { signOutEmby(); Net.main.post { afterSignIn(); done() } }
    override fun signOutAll(done: () -> Unit) = Net.bg {
      signOutEmby()
      editCfg { s -> for (k in listOf("ndToken", "ndSalt", "absToken")) s[k] = "" }
      Net.main.post { afterSignIn(); done() }
    }
    override fun checkUpdates() = updater.check(true)
    override fun news(done: (JSONObject?) -> Unit) = updater.news(done)
    override fun restart() = this@NativeHost.restart()
    override fun ui(work: () -> Unit) { act.runOnUiThread(work) }
  })
  override fun setAct(act: String, args: JSONObject, done: (JSONObject?) -> Unit) = settings.act(act, args) { r -> done(r) }

  private fun editCfg(f: (Store) -> Unit) { synchronized(this) { val s = Store.load(cfgFile); f(s); s.save(cfgFile) } }
  /** Tell Emby to forget this TV's sign-in (ignored if the server can't be reached), then forget it here. The address and user name stay. */
  private fun signOutEmby() {
    try { if (Net.session.ok) Net.send("POST", "/Sessions/Logout", null) } catch (_: Throwable) {}
    editCfg { s -> s["token"] = ""; s["userId"] = "" }
  }
  /** Someone signed in, out or switched: every screen starts again for them. */
  private fun afterSignIn() {
    Net.reload()
    view.signedInChanged()
    core.signedInChanged()
    view.home().setPrefs(homePrefs())
  }
  fun restart() {
    val i = act.packageManager.getLaunchIntentForPackage(act.packageName) ?: return
    i.addFlags(android.content.Intent.FLAG_ACTIVITY_CLEAR_TASK or android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
    act.startActivity(i)
    act.finish()
    Runtime.getRuntime().exit(0)
  }

  // ---------------- sign-in ----------------
  private val sign = SignLogic(object : SignLogic.Io {
    override val file get() = cfgFile
    override val device = android.os.Build.MODEL ?: "Google TV"
    override val version: String = try { act.packageManager.getPackageInfo(act.packageName, 0).versionName ?: "1.0" } catch (e: Exception) { "1.0" }
    override fun savedAddrs(): JSONObject = try { JSONObject(nprefs.getString("sign_addrs", "{}") ?: "{}") } catch (e: Exception) { JSONObject() }
    override fun saveAddrs(o: JSONObject) { nprefs.edit().putString("sign_addrs", o.toString()).apply() }
    override fun phonePage(): String = try { act.assets.open("pair.html").bufferedReader().use { it.readText() } } catch (e: Exception) { "" }
    override fun ui(work: () -> Unit) { act.runOnUiThread(work) }
    override fun changed(then: () -> Unit) {
      if (Net.reload()) { view.signedInChanged(keepCurrent = true); core.signedInChanged() }
      then()
    }
    override fun push(model: JSONObject) { (view.screen as? Signin)?.push(model) }
    override fun open() { openApp() }
  })
  private fun openApp() { Net.reload(); stack.clear(); stack.add("#/home"); show("#/home") }
  override fun signAct(act: String, args: JSONObject, done: (JSONObject?) -> Unit) {
    if (act == "open") { openApp(); done(JSONObject().put("ok", true)); return }
    sign.act(act, args) { r -> done(r) }
  }

  // ---------------- Who's watching ----------------
  /** Who the faces screen would show at start (the page's whoAtStart rules), or null for no question. */
  private fun savedPeople(): JSONObject? {
    val d = try { whoData() } catch (_: Throwable) { return null }
    val n = d.optJSONArray("people")?.length() ?: 0
    if (n == 0) return null
    val ask = nprefs.getBoolean("who_ask", true)
    if (Net.session.ok && (n < 2 || !ask)) return null
    return d.put("side", false).put("must", false)
  }
  private fun whoData(): JSONObject {
    val s = Store.load(cfgFile)
    val pj = s.peopleJson()
    val people = JSONArray()
    val arr = pj.optJSONArray("people") ?: JSONArray()
    for (i in 0 until arr.length()) {
      val p = arr.getJSONObject(i)
      val pic = if (p.optBoolean("emby") && p.optString("embyServer").isNotEmpty()) p.optString("embyServer") + "/Users/" + android.net.Uri.encode(p.optString("embyUserId")) + "/Images/Primary?maxWidth=240&quality=90" else ""
      people.put(JSONObject().put("id", p.optString("id")).put("name", p.optString("name").ifEmpty { "?" }).put("hasPin", p.optBoolean("hasPin")).put("pic", pic))
    }
    return JSONObject().put("ask", nprefs.getBoolean("who_ask", true)).put("active", pj.optString("active")).put("people", people)
  }
  override fun who() { try { view.who.show(whoData().put("side", true).put("must", false)) } catch (_: Throwable) {} }
  override fun whoFull() { try { val d = whoData(); if ((d.optJSONArray("people")?.length() ?: 0) > 0) view.who.show(d.put("side", false).put("must", false)) } catch (_: Throwable) {} }
  override fun pinCheck(id: String, pin: String): Boolean? = try {
    val arr = JSONObject(cfgFile.readText()).optJSONArray("profiles")
    var r: Boolean? = null
    for (i in 0 until (arr?.length() ?: 0)) {
      val p = arr!!.optJSONObject(i) ?: continue
      if (p.optString("id") != id) continue
      val sum = p.optString("pinHash")
      r = if (sum.isEmpty()) null else Pins.matches(p.optString("pinSalt"), pin, sum)
      break
    }
    r
  } catch (e: Exception) { null }
  override fun whoAct(act: String, args: JSONObject, done: (JSONObject?) -> Unit) {
    Net.bg {
      val r: JSONObject = try {
        when (act) {
          "switch" -> {
            editCfg { s -> s.switchTo(args.optString("id"), args.optString("pin")) }
            Net.main.post { afterSignIn(); openApp() }
            JSONObject().put("ok", true)
          }
          "add" -> {
            editCfg { s -> s.addPerson() }
            Net.main.post { afterSignIn(); stack.clear(); stack.add("#/login"); show("#/login") }
            JSONObject().put("ok", true)
          }
          "pin" -> { editCfg { s -> s.setPin(args.optString("id"), args.optString("current"), args.optString("pin")) }; JSONObject().put("ok", true).put("data", whoData()) }
          "remove" -> {
            var gone: JSONObject? = null
            editCfg { s -> gone = s.remove(args.optString("id"), args.optString("pin")) }
            // The server is told to forget that person's sign-in on this TV (best effort).
            gone?.let { p -> try { forget(p) } catch (_: Throwable) {} }
            if (args.optBoolean("active")) { Net.main.post { afterSignIn(); if (Net.session.ok) openApp() else { stack.clear(); stack.add("#/login"); show("#/login") } }; JSONObject().put("ok", true).put("reload", true) }
            else JSONObject().put("ok", true).put("data", whoData())
          }
          "ask" -> { nprefs.edit().putBoolean("who_ask", args.optBoolean("on", true)).apply(); JSONObject().put("ok", true).put("data", whoData()) }
          else -> JSONObject().put("ok", true).put("data", whoData())
        }
      } catch (e: Store.Wrong) { JSONObject().put("ok", false).put("err", e.message ?: "Couldn't do that.") }
      catch (e: Throwable) { JSONObject().put("ok", false).put("err", "Couldn't do that. Try again.") }
      Net.main.post { done(r) }
    }
  }
  private fun forget(p: JSONObject) {
    val server = p.optString("server"); val token = p.optString("token")
    if (server.isEmpty() || token.isEmpty()) return
    val c = java.net.URL("$server/Sessions/Logout").openConnection() as java.net.HttpURLConnection
    c.connectTimeout = 5000; c.readTimeout = 5000; c.requestMethod = "POST"; c.setRequestProperty("X-Emby-Token", token)
    try { c.responseCode } finally { c.disconnect() }
  }

  override fun keyboard(text: String, change: (String) -> Unit, done: (String?) -> Unit) = openBox(text, "search", change, done)
  override fun field(text: String, mode: String, change: (String) -> Unit, done: (String?) -> Unit) = openBox(text, mode, change, done)

  // ---------------- the TV keyboard ----------------
  /** An invisible text box under the native view takes the TV keyboard's typing and voice (as in Bridge). */
  private var box: KeyBox? = null
  private class KeyBox(ctx: Context) : android.widget.EditText(ctx) {
    var onBack: (() -> Unit)? = null
    override fun onKeyPreIme(keyCode: Int, event: KeyEvent): Boolean {
      if (keyCode == KeyEvent.KEYCODE_BACK && event.action == KeyEvent.ACTION_UP) { onBack?.invoke(); return true }
      return keyCode == KeyEvent.KEYCODE_BACK || super.onKeyPreIme(keyCode, event)
    }
  }
  private var watcher: android.text.TextWatcher? = null
  fun boxFocused() = box?.hasFocus() == true
  private fun openBox(text: String, mode: String, change: (String) -> Unit, done: (String?) -> Unit) {
    act.runOnUiThread {
      val b = box ?: KeyBox(act).also { k ->
        k.alpha = 0f; k.isSingleLine = true; k.isFocusableInTouchMode = true
        root.addView(k, 0, FrameLayout.LayoutParams(10, 10))
        box = k
      }
      watcher?.let { b.removeTextChangedListener(it) }
      b.inputType = when (mode) {
        "url" -> android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_URI or android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
        "user" -> android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS or android.text.InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
        "password" -> android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD
        else -> android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_AUTO_CORRECT
      }
      b.imeOptions = when (mode) { "search" -> android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH; "password" -> android.view.inputmethod.EditorInfo.IME_ACTION_DONE; else -> android.view.inputmethod.EditorInfo.IME_ACTION_NEXT } or (if (mode == "search") 0 else android.view.inputmethod.EditorInfo.IME_FLAG_NO_EXTRACT_UI)
      // Where the box is drawn (search box, or the sign-in box), so the keyboard sits the same way.
      (b.layoutParams as? FrameLayout.LayoutParams)?.let { lp ->
        val sc = (if (view.width > 0) view.width else root.width) / 1920f
        val field = mode != "search"
        lp.width = ((if (field) 1080 else 1739) * sc).toInt(); lp.height = ((if (field) 80 else 101) * sc).toInt()
        lp.leftMargin = ((if (field) 96 else 149) * sc).toInt(); lp.topMargin = ((if (field) 206 else 64) * sc).toInt()
        b.layoutParams = lp
      }
      b.setText(text); b.setSelection(text.length)
      val imm = act.getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager
      var closed = false
      fun close(result: String?) {
        if (closed) return; closed = true
        watcher?.let { b.removeTextChangedListener(it) }; watcher = null
        imm.hideSoftInputFromWindow(b.windowToken, 0)
        // The box must not get the focus back by itself (it was the first thing able to take it, so
        // the keyboard came back over the player and the remote typed into it).
        b.isFocusable = false; b.isFocusableInTouchMode = false
        b.clearFocus(); view.requestFocus()
        done(result)
      }
      watcher = object : android.text.TextWatcher {
        override fun beforeTextChanged(s: CharSequence?, a: Int, c: Int, d: Int) {}
        override fun onTextChanged(s: CharSequence?, a: Int, c: Int, d: Int) {}
        override fun afterTextChanged(s: android.text.Editable?) { change(s?.toString() ?: "") }
      }.also { b.addTextChangedListener(it) }
      b.setOnEditorActionListener { v, _, _ -> close(v.text.toString()); true }
      b.onBack = { close(null) }
      b.isFocusable = true; b.isFocusableInTouchMode = true
      b.requestFocus()
      b.post { imm.showSoftInput(b, android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT) }
    }
  }
}
