package app.scrappy.player.tv

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.os.SystemClock
import android.view.KeyEvent
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min

/**
 * Edit subtitles, drawn by the app itself (a port of the page's dialog in menu.js, for when the web part
 * is off), in the same drawer as Edit home. The subtitles on this video first, a separate file can be
 * deleted. Then "Find more online": Left/Right changes the language in place, OK searches the sources set
 * up on Emby, and OK on a result downloads it. Back closes.
 */
class SubsEdit(private val tv: TvView, private val io: Io) : TvView.Sheet {
  interface Io {
    fun lang(): String
    fun setLang(code: String)
    fun toast(msg: String, error: Boolean)
    /** Something on the server changed (a subtitle added or deleted): screens fetch again. */
    fun changed()
  }

  companion object {
    val LANGS = listOf("eng" to "English", "spa" to "Spanish", "fre" to "French", "ger" to "German", "ita" to "Italian", "por" to "Portuguese",
      "dut" to "Dutch", "swe" to "Swedish", "nor" to "Norwegian", "dan" to "Danish", "fin" to "Finnish", "pol" to "Polish", "rus" to "Russian",
      "tur" to "Turkish", "ara" to "Arabic", "hin" to "Hindi", "jpn" to "Japanese", "kor" to "Korean", "chi" to "Chinese")

    /** The subtitle streams of an item as the page lists them. */
    fun streams(it: JSONObject): List<JSONObject> {
      val a = it.optJSONArray("MediaStreams")?.takeIf { it.length() > 0 }
        ?: it.optJSONArray("MediaSources")?.optJSONObject(0)?.optJSONArray("MediaStreams") ?: JSONArray()
      return (0 until a.length()).mapNotNull { a.optJSONObject(it) }.filter { it.optString("Type") == "Subtitle" }
    }

    /** Search answers, hash matches (made for this exact file) first, otherwise in the order Emby gave. At most 40. */
    fun results(v: Any?): List<JSONObject> {
      val a = v as? JSONArray ?: return emptyList()
      val l = (0 until a.length()).mapNotNull { a.optJSONObject(it) }
      return l.withIndex().sortedWith(compareBy({ if (it.value.optBoolean("IsHashMatch")) 0 else 1 }, { it.index })).map { it.value }.take(40)
    }

    fun resultLine(r: JSONObject): String = listOfNotNull(
      r.optString("ProviderName").ifEmpty { null }, r.optString("Format").ifEmpty { null },
      r.optDouble("CommunityRating", 0.0).takeIf { it > 0 }?.let { (if (it % 1.0 == 0.0) it.toInt().toString() else it.toString()) + "★" },
      r.optLong("DownloadCount", 0L).takeIf { it > 0 }?.let { String.format(java.util.Locale.US, "%,d downloads", it) },
    ).joinToString(" · ")
  }

  /** One line of the drawer. kind: label, cur (a subtitle on the video), none, lang, note, res (a search result). */
  private class Row(val kind: String, val title: String = "", val sub: String = "", val o: JSONObject? = null) {
    var btn = ""        // the button's words now ("Delete", "Deleting…", "Download", "✓ Added")
    var busy = false
  }

  override var open = false; private set
  private var id = ""
  private var item: JSONObject? = null
  private var heading = ""
  private var episode = false
  private var rows = ArrayList<Row>()
  private var searching = false
  private var searched: String? = null      // an answer in words instead of results ("Nothing found…", an error)
  private var found = ArrayList<Row>()
  private var lang = 0
  private var f = 0
  private var openedAt = 0L
  private var closing = 0L
  private var okArmed = false
  private var loading = false
  private val scroll = Glide()
  private var last = 0L
  private var gen = 0

  fun open(itemId: String) {
    id = itemId; item = null; heading = ""; episode = false
    found.clear(); searched = null; searching = false
    lang = max(0, LANGS.indexOfFirst { it.first == io.lang() })
    f = -1; okArmed = false; loading = true
    open = true; closing = 0L; openedAt = SystemClock.uptimeMillis()
    scroll.set(0f, true)
    tv.sheet = this
    build()
    fetch()
    tv.invalidate()
  }

  private fun fetch(then: (() -> Unit)? = null) {
    val g = ++gen
    Net.bg {
      val v = try { Net.getNow("/Users/{userId}/Items/$id?Fields=MediaStreams,MediaSources", false) as? JSONObject } catch (e: Throwable) {
        Net.main.post { if (g == gen && open) { if (item == null) { io.toast((e.message ?: "Couldn't reach the server.").removePrefix("Error: "), true); close() } } }
        return@bg
      }
      Net.main.post {
        if (g != gen || !open || v == null) return@post
        item = v; loading = false
        episode = v.optString("Type") == "Episode"
        heading = if (episode) listOf(v.optString("SeriesName"), "S${v.optInt("ParentIndexNumber")}:E${v.optInt("IndexNumber")}", v.optString("Name")).filter { it.isNotBlank() }.joinToString(" · ")
          else v.optString("Name")
        build(); then?.invoke(); tv.invalidate()
      }
    }
  }

  /** The rows from what is known now; focus stays on the same kind of row where it can. */
  private fun build() {
    val was = rows.getOrNull(f)
    val out = ArrayList<Row>()
    out.add(Row("label", if (episode) "ON THIS EPISODE" else "ON THIS TITLE"))
    val it = item
    if (it == null) out.add(Row("none", "Loading…"))
    else {
      val list = streams(it)
      if (list.isEmpty()) out.add(Row("none", "No subtitles yet."))
      for (s in list) {
        val ext = s.optBoolean("IsExternal")
        val file = s.optString("Path").split('/', '\\').lastOrNull()?.takeIf { it.isNotBlank() }
        out.add(Row("cur", s.optString("DisplayTitle").ifEmpty { s.optString("Language").ifEmpty { "Subtitle" } },
          if (ext) "Separate file" + (if (file != null) " · $file" else "") else "Built into the video file", s).apply { btn = if (ext) "Delete" else "Can't delete" })
      }
    }
    out.add(Row("label", "FIND MORE ONLINE"))
    out.add(Row("lang"))
    if (searching) out.add(Row("none", "Searching…"))
    else if (searched != null) out.add(Row("none", searched!!))
    else out.addAll(found)
    out.add(Row("note", "Subtitles out of sync? While watching, use Subtitle timing in the player's settings."))
    rows = out
    // Focus: the same row object if it is still there, else the language row (the first thing to do on a video without subtitles).
    f = when {
      was != null && rows.indexOf(was) >= 0 -> rows.indexOf(was)
      was?.kind == "cur" -> rows.indexOfFirst { it.kind == "cur" }.takeIf { it >= 0 } ?: rows.indexOfFirst { it.kind == "lang" }
      was?.kind == "res" && found.isNotEmpty() -> rows.indexOf(found[0])
      else -> rows.indexOfFirst { it.kind == "cur" && it.o?.optBoolean("IsExternal") == true }.takeIf { it >= 0 } ?: rows.indexOfFirst { it.kind == "lang" }
    }
  }

  private fun focusable(r: Row) = r.kind == "cur" || r.kind == "lang" || r.kind == "res"

  private fun close() {
    if (!open || closing != 0L) return
    closing = SystemClock.uptimeMillis(); gen++
    tv.invalidate()
  }

  // ---------------- keys ----------------

  override fun key(e: KeyEvent): Boolean {
    if (!open) return false
    if (closing != 0L) return true
    val down = e.action == KeyEvent.ACTION_DOWN
    when (e.keyCode) {
      KeyEvent.KEYCODE_DPAD_UP -> if (down) step(-1)
      KeyEvent.KEYCODE_DPAD_DOWN -> if (down) step(1)
      KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_DPAD_RIGHT -> if (down && rows.getOrNull(f)?.kind == "lang") {
        lang = (lang + (if (e.keyCode == KeyEvent.KEYCODE_DPAD_LEFT) LANGS.size - 1 else 1)) % LANGS.size
      }
      KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER -> {
        if (down && e.repeatCount == 0) okArmed = true
        else if (!down && okArmed) { okArmed = false; ok() }
      }
      KeyEvent.KEYCODE_BACK, KeyEvent.KEYCODE_ESCAPE -> if (!down) close()
      else -> return true
    }
    tv.invalidate()
    return true
  }

  private fun step(d: Int) {
    var i = f + d
    while (i in rows.indices && !focusable(rows[i])) i += d
    if (i in rows.indices) f = i
    else if (d < 0) scroll.set(0f)   // at the top: show the heading again
  }

  private fun ok() {
    val r = rows.getOrNull(f) ?: return
    when (r.kind) {
      "lang" -> search()
      "cur" -> if (r.o?.optBoolean("IsExternal") == true && !r.busy) delete(r)
      "res" -> if (!r.busy && r.btn != "✓ Added") download(r)
    }
  }

  private fun delete(r: Row) {
    val index = r.o?.opt("Index") ?: return
    r.busy = true; r.btn = "Deleting…"
    val g = gen
    Net.bg {
      try {
        Net.send("DELETE", "/Videos/$id/Subtitles/$index", null)
        Net.main.post { if (g != gen) return@post; io.toast("Subtitle deleted", false); io.changed(); fetch() }
      } catch (e: Throwable) {
        Net.main.post { r.busy = false; r.btn = "Delete"; io.toast(err(e), true); tv.invalidate() }
      }
    }
  }

  private fun search() {
    val code = LANGS[lang].first
    io.setLang(code)
    searching = true; searched = null; found.clear()
    build(); f = rows.indexOfFirst { it.kind == "lang" }
    val g = ++gen
    Net.bg {
      val v = try { Net.getNow("/Items/$id/RemoteSearch/Subtitles/$code?IsPerfectMatch=false", false) } catch (e: Throwable) {
        Net.main.post { if (g != gen) return@post; searching = false; searched = err(e); build(); tv.invalidate() }
        return@bg
      }
      Net.main.post {
        if (g != gen) return@post
        searching = false
        val list = results(v)
        found = ArrayList(list.map { o ->
          Row("res", (if (o.optBoolean("IsHashMatch")) "HASH MATCH  " else "") + o.optString("Name").ifEmpty { o.optString("Id") }, resultLine(o), o).apply { btn = "Download" }
        })
        searched = if (found.isEmpty()) "Nothing found in that language." else null
        build()
        f = if (found.isNotEmpty()) rows.indexOf(found[0]) else rows.indexOfFirst { it.kind == "lang" }
        tv.invalidate()
      }
    }
  }

  private fun download(r: Row) {
    val sid = r.o?.optString("Id") ?: return
    r.busy = true; r.btn = "Downloading…"
    val g = gen
    Net.bg {
      try {
        Net.post("/Items/$id/RemoteSearch/Subtitles/" + java.net.URLEncoder.encode(sid, "UTF-8").replace("+", "%20"), null)
        Net.main.post {
          r.busy = false; r.btn = "✓ Added"; tv.invalidate()
          io.changed()
          Net.main.postDelayed({ if (g == gen && open) fetch() }, 1500)
        }
      } catch (e: Throwable) {
        Net.main.post { r.busy = false; r.btn = "Download"; io.toast(err(e), true); tv.invalidate() }
      }
    }
  }

  private fun err(e: Throwable) = (e.message ?: "Something went wrong").removePrefix("Error: ").let { if (it.startsWith("HTTP ") || it.contains("resolve host") || it.contains("timeout", true)) "Couldn't reach the server. Try again." else it }

  // ---------------- drawing ----------------

  private val r = RectF()
  private val fill = Ui.fill(0)
  private val pTitle = Ui.text(Ui.f800, 34f, Ui.TEXT)
  private val pSub = Ui.text(Ui.f500, 18f, Ui.MUTED)
  private val pLabel = Ui.text(Ui.f800, 14f, Ui.MUTED, 0.12f)
  private val pRow = Ui.text(Ui.f600, 21f, Ui.TEXT)
  private val pRowSub = Ui.text(Ui.f500, 16f, Ui.MUTED)
  private val pTag = Ui.text(Ui.f800, 12f, Ui.MUTED, 0.08f)
  private val pHash = Ui.text(Ui.f800, 12f, Ui.WHITE, 0.08f)
  private val pBtn = Ui.text(Ui.f700, 18f, Ui.TEXT).apply { textAlign = Paint.Align.CENTER }
  private val pNone = Ui.text(Ui.f500, 19f, Ui.MUTED)
  private val pLang = Ui.text(Ui.f700, 21f, Ui.TEXT)
  private val pHintB = Ui.text(Ui.f700, 16f, Ui.TEXT)
  private val pHint = Ui.text(Ui.f500, 16f, Ui.MUTED)
  private val arrow = Ui.stroke(Ui.TEXT, 2.6f)
  private val DARK = 0xFF1A0F10.toInt()
  private val DRAWER = 0xFF1A1112.toInt()

  private val W = 760f
  private val PAD = 40f
  private val LIST_TOP = 172f
  private val LIST_BOTTOM = 1040f

  private fun height(r: Row) = when (r.kind) { "label" -> 46f; "none" -> 56f; "note" -> 70f; "lang" -> 74f; else -> 80f }

  override fun draw(c: Canvas, now: Long): Boolean {
    if (!open) return false
    val dt = if (last == 0L) 16f else (now - last).coerceIn(1, 64).toFloat()
    last = now
    val a = if (closing != 0L) 1f - Ui.ease(((now - closing) / 200f).coerceIn(0f, 1f)) else Ui.ease(((now - openedAt) / 300f).coerceIn(0f, 1f))
    if (closing != 0L && a <= 0f) { open = false; closing = 0L; last = 0L; if (tv.sheet === this) tv.sheet = null; tv.invalidate(); return false }
    var anim = a < 1f || closing != 0L

    fill.color = Ui.alpha(Ui.BG, 0.6f * a); c.drawRect(0f, 0f, Ui.W, Ui.H, fill)
    val x0 = Ui.W - W + (1f - a) * 80f
    c.save()
    if (a < 1f) c.saveLayerAlpha(x0 - 60f, 0f, Ui.W, Ui.H, (255 * a).toInt()) else c.save()
    for (i in 0 until 6) { fill.color = Ui.alpha(0xFF000000.toInt(), 0.09f * (6 - i) / 6f); c.drawRect(x0 - 10f * (i + 1), 0f, x0, Ui.H, fill) }
    fill.color = DRAWER; c.drawRect(x0, 0f, Ui.W, Ui.H, fill)
    val lx = x0 + PAD
    val rx = Ui.W - PAD
    Ui.line(c, "Edit subtitles", lx, 52f, 42f, pTitle)
    Ui.line(c, Ui.fit(heading, pSub, rx - lx), lx, 98f, 24f, pSub)
    var hx = lx
    val hints = if (rows.getOrNull(f)?.kind == "lang") listOf("◀ ▶" to " language", "OK" to " search", "Back" to " close") else listOf("OK" to " choose", "Back" to " close")
    for ((b, t) in hints) {
      Ui.line(c, b, hx, 132f, 22f, pHintB); hx += pHintB.measureText(b)
      Ui.line(c, t, hx, 132f, 22f, pHint); hx += pHint.measureText(t) + 22f
    }

    // Rows, scrolled so the focused one stays in view.
    val tops = FloatArray(rows.size)
    var y = 0f
    for (i in rows.indices) { tops[i] = y; y += height(rows[i]) }
    val total = y
    val viewH = LIST_BOTTOM - LIST_TOP
    if (f in rows.indices) {
      var target = scroll.to
      val fy = tops[f]; val fh = height(rows[f])
      if (fy + fh - target > viewH - 30f) target = fy + fh - (viewH - 30f)
      if (fy - target < 40f) target = fy - 40f
      scroll.set(target.coerceIn(0f, max(0f, total - viewH)))
    }
    anim = scroll.step(dt) || anim
    c.save(); c.clipRect(x0, LIST_TOP - 6f, Ui.W, LIST_BOTTOM)
    val bw = 168f
    for (i in rows.indices) {
      val row = rows[i]
      val top = LIST_TOP + tops[i] - scroll.pos
      val h = height(row)
      if (top > LIST_BOTTOM || top + h < LIST_TOP - 16f) continue
      val foc = i == f
      when (row.kind) {
        "label" -> Ui.line(c, row.title, lx, top + 16f, 22f, pLabel)
        "none" -> Ui.line(c, row.title, lx + 4f, top + 10f, 30f, pNone)
        "note" -> {
          val lines = wrap(row.title, pHint, rx - lx)
          lines.forEachIndexed { n, s -> Ui.line(c, s, lx, top + 16f + n * 24f, 22f, pHint) }
        }
        "lang" -> {
          // ‹ English ›  then the Search button.
          val sw = 150f
          r.set(lx, top, rx - sw - 12f, top + 62f)
          fill.color = if (foc) Ui.TEXT else Ui.BUTTON; c.drawRoundRect(r, 14f, 14f, fill)
          val ink = if (foc) DARK else Ui.TEXT
          arrow.color = ink; pLang.color = ink
          val cy = top + 31f
          c.drawLine(r.left + 30f, cy - 9f, r.left + 22f, cy, arrow); c.drawLine(r.left + 22f, cy, r.left + 30f, cy + 9f, arrow)
          c.drawLine(r.right - 30f, cy - 9f, r.right - 22f, cy, arrow); c.drawLine(r.right - 22f, cy, r.right - 30f, cy + 9f, arrow)
          pLang.textAlign = Paint.Align.CENTER
          Ui.line(c, LANGS[lang].second, r.centerX(), top + 17f, 28f, pLang)
          pLang.textAlign = Paint.Align.LEFT
          r.set(rx - sw, top, rx, top + 62f)
          fill.color = if (searching) Ui.BUTTON else Ui.RED; c.drawRoundRect(r, 14f, 14f, fill)
          pBtn.color = Ui.WHITE; Ui.line(c, if (searching) "Searching…" else "Search", r.centerX(), top + 18f, 26f, pBtn)
        }
        else -> {
          // A subtitle on the video, or a search result: words on the left, its button on the right.
          r.set(lx, top, rx, top + 70f)
          if (foc) { fill.color = Ui.TEXT; c.drawRoundRect(r, 14f, 14f, fill) } else { fill.color = 0x0AFFFFFF; c.drawRoundRect(r, 14f, 14f, fill) }
          var tx = lx + 18f
          val textR = rx - bw - 16f
          val enabled = row.kind == "res" || row.o?.optBoolean("IsExternal") == true
          var title = row.title
          if (row.kind == "res" && title.startsWith("HASH MATCH  ")) {
            title = title.removePrefix("HASH MATCH  ")
            val tw = pHash.measureText("HASH MATCH") + 16f
            r.set(tx, top + 15f, tx + tw, top + 37f); fill.color = Ui.RED; c.drawRoundRect(r, 7f, 7f, fill)
            Ui.line(c, "HASH MATCH", tx + 8f, top + 15f, 22f, pHash)
            tx += tw + 10f
          }
          var tagW = 0f
          if (row.kind == "cur") {
            val tag = if (row.o?.optBoolean("IsExternal") == true) "FILE" else "IN VIDEO"
            tagW = pTag.measureText(tag) + 18f
            r.set(textR - tagW, top + 24f, textR, top + 46f)
            fill.color = if (foc) 0xFFE7D6D7.toInt() else Ui.BUTTON; c.drawRoundRect(r, 7f, 7f, fill)
            pTag.color = if (foc) 0xFF6B5455.toInt() else Ui.MUTED
            Ui.line(c, tag, r.left + 9f, top + 24f, 22f, pTag)
            tagW += 12f
          }
          pRow.color = if (foc) DARK else Ui.TEXT
          Ui.line(c, Ui.fit(title, pRow, textR - tagW - tx), tx, top + 11f, 28f, pRow)
          pRowSub.color = if (foc) 0xFF6B5455.toInt() else Ui.MUTED
          Ui.line(c, Ui.fit(row.sub, pRowSub, textR - tagW - (lx + 18f)), lx + 18f, top + 40f, 22f, pRowSub)
          r.set(rx - bw - 10f, top + 11f, rx - 10f, top + 59f)
          val added = row.btn == "✓ Added"
          fill.color = when { !enabled -> 0x00000000; foc && row.kind == "cur" -> 0xFFE7D6D7.toInt(); foc -> Ui.RED; added -> 0xFF1F3A27.toInt(); else -> Ui.BUTTON }
          c.drawRoundRect(r, 12f, 12f, fill)
          pBtn.color = when { !enabled -> if (foc) 0xFF9C8586.toInt() else 0xFF7A6465.toInt(); foc && row.kind == "cur" -> 0xFFC2262C.toInt(); foc -> Ui.WHITE; row.kind == "cur" -> 0xFFF0453F.toInt(); else -> Ui.TEXT }
          Ui.line(c, row.btn, r.centerX(), top + 21f, 28f, pBtn)
        }
      }
    }
    c.restore()
    c.restore(); c.restore()
    if (!anim) last = 0L
    return anim
  }

  private fun wrap(s: String, p: Paint, w: Float): List<String> {
    val out = ArrayList<String>(); var line = ""
    for (word in s.split(' ')) {
      val t = if (line.isEmpty()) word else "$line $word"
      if (p.measureText(t) > w && line.isNotEmpty()) { out.add(line); line = word } else line = t
    }
    if (line.isNotEmpty()) out.add(line)
    return out
  }
}
