package app.scrappy.player.tv

import org.json.JSONArray
import org.json.JSONObject

/**
 * The rows of the Settings screen and what they do, in the app's own code (a port of tvsettings.js),
 * for when the web part is off. Same rows, words and keys as the page showed on the TV, without
 * Music and Audiobooks (off the TV until their redesign).
 */
class SettingsModel(private val io: Io) {
  interface Io {
    fun pref(key: String): String
    fun setPref(key: String, value: String)
    /** Every saved key (for "Forget my per-show picks"). */
    fun keys(): Set<String>
    fun remove(key: String)
    val version: String
    /** Emby sign-in now: user name and server name, or null when signed out. */
    fun emby(): Pair<String, String>?
    /** The picture cache on this TV, in bytes. */
    fun cacheBytes(): Long
    fun clearCache()
    fun trimCache(maxMb: Int)
    fun go(hash: String)
    /** Sign out of Emby (the current person). */
    fun signOut(done: () -> Unit)
    fun signOutAll(done: () -> Unit)
    fun checkUpdates()
    fun news(done: (JSONObject?) -> Unit)
    fun restart()
    fun ui(work: () -> Unit)
  }

  companion object {
    val DEFAULTS = mapOf(
      "autoplay" to "on", "upNextSecs" to "10", "skipIntro" to "off", "skipCredits" to "off", "quality" to "", "heroMode" to "picks",
      "skipBack" to "10", "skipFwd" to "10", "tvSoundThrough" to "off",
      "subStart" to "default", "subLang" to "eng", "subScale" to "1", "subStyle" to "outline", "audioLang" to "", "nightMode" to "off", "volBoost" to "off",
      "reduceMotion" to "off", "introSplash" to "on", "cacheMax" to "0", "updAuto" to "on",
    )
    private val QUALITIES = listOf("" to "Original", "40000000" to "40 Mbps · 4K", "20000000" to "20 Mbps · 1080p", "10000000" to "10 Mbps · 1080p", "6000000" to "6 Mbps · 720p", "3000000" to "3 Mbps · 720p", "1500000" to "1.5 Mbps · 480p")
    private val LANGS = listOf("eng" to "English", "spa" to "Spanish", "fre" to "French", "ger" to "German", "ita" to "Italian", "por" to "Portuguese", "dut" to "Dutch", "swe" to "Swedish", "nor" to "Norwegian", "dan" to "Danish", "fin" to "Finnish", "pol" to "Polish", "rus" to "Russian", "tur" to "Turkish", "ara" to "Arabic", "hin" to "Hindi", "jpn" to "Japanese", "kor" to "Korean", "chi" to "Chinese")
    fun mb(b: Long) = if (b >= 1024L * 1024 * 1024) String.format(java.util.Locale.US, "%.1f GB", b / (1024.0 * 1024 * 1024)) else "${maxOf(0L, Math.round(b / (1024.0 * 1024)))} MB"
  }

  private fun on(k: String) = io.pref(k) == "on"
  private fun grp(label: String) = JSONObject().put("t", "grp").put("label", label)
  private fun sw(key: String, label: String, desc: String, v: Boolean = on(key)) = JSONObject().put("t", "sw").put("key", key).put("label", label).put("desc", desc).put("on", v)
  private fun ch(key: String, label: String, desc: String, opts: List<Pair<String, String>>, cur: String = io.pref(key)) = JSONObject().put("t", "ch").put("key", key).put("label", label).put("desc", desc)
    .put("vals", JSONArray(opts.map { it.first })).put("opts", JSONArray(opts.map { it.second })).put("cur", maxOf(0, opts.indexOfFirst { it.first == cur }))
  private fun bt(act: String, label: String, desc: String, btn: String, extra: JSONObject.() -> Unit = {}) = JSONObject().put("t", "bt").put("act", act).put("label", label).put("desc", desc).put("btn", btn).apply(extra)
  private fun sec(id: String, name: String, kicker: String, vararg rows: JSONObject) = JSONObject().put("id", id).put("name", name).put("kicker", kicker).put("rows", JSONArray(rows.toList()))

  fun model(): JSONObject {
    val emby = io.emby()
    val seek = if (io.pref("skipBack") == io.pref("skipFwd")) io.pref("skipBack") else "10"
    val cache = try { mb(io.cacheBytes()) } catch (_: Throwable) { "" }
    val ver = io.version
    val sections = JSONArray()
      .put(JSONObject().put("h", "YOU"))
      .put(sec("account", "Account & servers", "SETTINGS",
        grp("SIGNED IN"),
        if (emby != null) bt("server", "Emby · Movies & TV", "${emby.first}${if (emby.second.isNotEmpty()) " on " + emby.second else ""} · ● Connected", "Switch account") { put("arg", "emby").put("letter", "E") }
        else bt("switch", "Emby · Movies & TV", "Not signed in", "Sign in") { put("arg", "emby").put("letter", "E").put("red", true) },
        grp("THIS TV"),
        bt("signoutAll", "Sign out of everything", "Removes all three accounts from this TV.", "Sign out of all")))
      .put(JSONObject().put("h", "PLAYBACK"))
      .put(sec("tv", "Movies & TV", "PLAYBACK",
        grp("PLAYING"),
        sw("autoplay", "Auto-play next episode", "Starts the next episode when one ends."),
        ch("upNextSecs", "Countdown before the next episode", "How long the “Up next” card waits.", listOf("5" to "5s", "10" to "10s", "20" to "20s")),
        sw("skipIntro", "Skip intros automatically", "Uses the intro markers on Emby. Off: shows a Skip Intro button."),
        sw("skipCredits", "Skip credits to the next episode", "Only when Emby marks where the credits start. Otherwise Up next shows near the end, as now."),
        sw("tvSoundThrough", "Send Dolby and DTS untouched to a soundbar", "Off: Scrappy decodes the sound itself, which is the safe choice. On this TV, sending it untouched can freeze the film after skipping."),
        ch("seek", "Seek step", "How far the skip buttons jump.", listOf("5" to "5s", "10" to "10s", "30" to "30s"), seek),
        grp("QUALITY"),
        ch("quality", "Streaming quality", "Original plays the file as it is. Lower saves data and avoids buffering on a slow connection.", QUALITIES),
        grp("HOME SCREEN"),
        ch("heroMode", "Home banner", "What the big banner at the top shows.", listOf("picks" to "Picks for you", "recent" to "Recently added", "off" to "Off"))))
      .put(sec("subs", "Subtitles & audio", "PLAYBACK",
        grp("SUBTITLES"),
        ch("subStart", "Which subtitles start", "A pick you make for a show always wins.", listOf("default" to "Show’s own default", "mine" to "Always my language", "off" to "Off unless I turn them on")),
        ch("subLang", "Subtitle language", "Used by “Always my language” and subtitle downloads.", LANGS),
        ch("subScale", "Subtitle size", "", listOf("0.8" to "Small", "1" to "Medium", "1.25" to "Large", "1.5" to "Extra large")),
        ch("subStyle", "Subtitle style", "Outline, shadow or a dark box behind the text.", listOf("outline" to "Outline", "shadow" to "Shadow", "box" to "Box")),
        bt("resetSubs", "Forget my per-show picks", "Go back to every show’s own default.", "Reset"),
        grp("AUDIO"),
        ch("audioLang", "Preferred audio language", "Picked when a film or show has more than one.", listOf("" to "Original language") + LANGS),
        sw("nightMode", "Night mode", "Evens out loud explosions and quiet voices."),
        sw("volBoost", "Volume boost", "Lets the volume go up to 150% for quiet files.")))
      .put(JSONObject().put("h", "APP"))
      .put(sec("look", "Look & feel", "APP",
        grp("DISPLAY"),
        sw("reduceMotion", "Reduce motion", "Fewer animations, and the home banner doesn’t slide by itself."),
        sw("introSplash", "Opening screen", "The SCRAPPY MEDIA CENTER screen when Scrappy opens."),
        grp("STORAGE"),
        bt("clearCache", "Picture cache", "Posters and covers kept on this TV so pages load fast.${if (cache.isNotEmpty()) " Using $cache." else ""}", "Clear"),
        ch("cacheMax", "Cache size limit", "The oldest pictures are removed when it gets bigger.", listOf("0" to "No limit", "500" to "500 MB", "1024" to "1 GB", "2048" to "2 GB", "5120" to "5 GB"))))
      .put(sec("updates", "Updates", "APP",
        bt("check", "Version $ver", "Looks for a newer Scrappy Media Center.", "Check now"),
        sw("updAuto", "Install updates when Scrappy starts", "A downloaded update installs the next time Scrappy opens.", io.pref("updAuto") != "off")))
      .put(sec("about", "About & help", "APP",
        bt("goUpdates", "Version $ver", "Scrappy Media Center for Emby, Navidrome and Audiobookshelf.", "Updates"),
        bt("news", "What’s new", "What changed in the latest update.", "Read"),
        bt("tips", "Remote tips", "The handy things the remote can do in Scrappy.", "Show"),
        bt("restart", "Restart Scrappy", "Closes Scrappy completely and opens it again. Use this if something is stuck. Nobody is signed out.", "Restart")))
    return JSONObject().put("sections", sections)
  }

  /** Same answers as tvsettings.js act(): { ok, toast, err, info: {title, lines}, model }. */
  fun act(a: String, args: JSONObject, done: (JSONObject) -> Unit) {
    fun ok() = JSONObject().put("ok", true)
    try {
      when (a) {
        "model" -> done(ok().put("model", model()))
        "set" -> {
          val key = args.optString("key"); val value = args.optString("value")
          if (key == "seek") { io.setPref("skipBack", value); io.setPref("skipFwd", value) } else io.setPref(key, value)
          if (key == "cacheMax") value.toIntOrNull()?.takeIf { it > 0 }?.let { io.trimCache(it) }
          done(ok())
        }
        "switch", "server" -> { io.go("#/servers/" + args.optString("k", args.optString("arg", "emby"))); done(ok()) }
        "signout" -> io.signOut { io.ui { done(ok().put("toast", "Signed out of Emby.").put("model", model())) } }
        "signoutAll" -> io.signOutAll { io.ui { io.go("#/login"); done(ok()) } }
        "resetSubs" -> {
          var n = 0
          for (k in io.keys()) {
            if (!k.startsWith("tracks:")) continue
            val v = try { JSONObject(io.pref(k)) } catch (_: Throwable) { continue }
            if (v.has("sub")) { v.remove("sub"); io.setPref(k, v.toString()); n++ }
          }
          done(ok().put("toast", if (n > 0) "Forgot your subtitle picks for $n ${if (n == 1) "show" else "shows"}." else "There were no picks to forget."))
        }
        "clearCache" -> { io.clearCache(); done(ok().put("toast", "Picture cache cleared.").put("model", model())) }
        "check" -> { io.checkUpdates(); done(ok()) }
        "news" -> io.news { r -> done(if (r == null) JSONObject().put("ok", false).put("err", "Couldn't fetch the list of changes just now.") else ok().put("info", r)) }
        "tips" -> done(ok().put("info", JSONObject().put("title", "Remote tips").put("lines", JSONArray(listOf(
          "Hold OK on any poster for a quick menu.",
          "Press Left at the edge of a screen to open the side bar.",
          "On Movies and TV Shows, press Up from the top row for Sort, Show and Genre. Press Right at the edge for A to Z.",
          "While something plays, Left and Right skip and OK pauses. Back closes what is open, then leaves.",
          "Switch person from your picture at the top of the side bar.",
        )))))
        "restart" -> { io.restart(); done(ok()) }
        else -> done(JSONObject().put("ok", false).put("err", "Unknown setting"))
      }
    } catch (e: Throwable) { done(JSONObject().put("ok", false).put("err", (e.message ?: "Something went wrong").removePrefix("Error: "))) }
  }
}
