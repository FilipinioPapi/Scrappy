package app.scrappy.player.tv

import android.content.Context
import android.graphics.Canvas
import android.graphics.RectF
import android.os.SystemClock
import android.view.View

/**
 * The little messages at the bottom ("Marked as watched", "Couldn't reach the server"), drawn by the
 * app itself over everything (screens and the player), the same look as the page's toasts: a dark
 * rounded box with a thin border (red for a problem), rising in, gone after 4 seconds.
 */
class ToastView(ctx: Context) : View(ctx) {
  init { Ui.init(ctx); isFocusable = false; visibility = GONE }
  private class T(val text: String, val error: Boolean, val at: Long)
  private val list = ArrayList<T>()
  private val bg = Ui.fill(0xFF1E1415.toInt())
  private val line = Ui.stroke(Ui.LINE, 1.4f)
  private val bad = Ui.stroke(0xFFCC1921.toInt(), 1.4f)
  private val p = Ui.text(Ui.f500, 22f, Ui.TEXT)
  private val r = RectF()
  private val SHOW = 4000L

  fun show(text: String, error: Boolean) {
    if (text.isBlank()) return
    list.add(T(text, error, SystemClock.uptimeMillis()))
    while (list.size > 3) list.removeAt(0)
    visibility = VISIBLE
    invalidate()
  }

  override fun onDraw(c: Canvas) {
    val now = SystemClock.uptimeMillis()
    list.removeAll { now - it.at > SHOW + 250 }
    if (list.isEmpty()) { visibility = GONE; return }
    c.save(); c.scale(width / Ui.W, height / Ui.H)
    var bottom = Ui.H - 29f
    var moving = false
    for (t in list.asReversed()) {
      val age = now - t.at
      val a = Ui.ease(if (age < 350) age / 350f else if (age > SHOW) 1f - (age - SHOW) / 250f else 1f).coerceIn(0f, 1f)
      if (age < 350 || age > SHOW) moving = true
      val text = Ui.fit(t.text, p, 747f - 48f)
      val w = p.measureText(text) + 48f
      val h = 52f
      val rise = (1f - a) * 12f
      r.set((Ui.W - w) / 2f, bottom - h + rise, (Ui.W + w) / 2f, bottom + rise)
      bg.alpha = (255 * a).toInt(); c.drawRoundRect(r, 16f, 16f, bg)
      val b = if (t.error) bad else line
      b.alpha = (255 * a).toInt(); c.drawRoundRect(r, 16f, 16f, b)
      p.alpha = (255 * a).toInt(); Ui.line(c, text, r.left + 24f, r.top, h, p)
      bottom -= h + 11f
    }
    c.restore()
    if (moving) postInvalidateOnAnimation()
    else postInvalidateDelayed(list.minOf { SHOW - (now - it.at) }.coerceAtLeast(16))
  }
}
