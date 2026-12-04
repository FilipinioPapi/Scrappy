package app.scrappy.player

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.view.KeyEvent
import android.view.WindowManager
import android.widget.EditText
import android.widget.FrameLayout
import app.scrappy.player.tv.NativeHost
import app.scrappy.player.tv.Net

/**
 * Scrappy Media Center with no web part: no WebView and no Rust, only the app's own screens and player
 * (NativeHost). Opened from the TV's app row in the Scrappy Media Center build. While the web part is
 * switched on again (--ez web true, or by itself if the all-native app ever fails to start) it hands straight
 * over to MainActivity, the hybrid app, and closes.
 *   adb shell am start -n app.scrappy.player.native/app.scrappy.player.NativeActivity --ez web false   (all native)
 *   ... --ez web true                                                                                  (back to the hybrid app)
 */
class NativeActivity : Activity() {
  companion object {
    private const val PREFS = "scrappy_native"
    /** The web part still runs (MainActivity). Switched with --ez web true|false. */
    fun webOn(a: Activity) = a.getSharedPreferences(PREFS, 0).getBoolean("web_part", false)
    /** How long out of sight before Scrappy closes itself. */
    private const val CLOSE_AFTER = 3L * 60 * 1000
  }

  private var host: NativeHost? = null
  private var backArmed = false
  private var backUpAt = 0L

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    intent?.let { switch(it) }
    if (webOn(this)) { hybrid(intent); return }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    window.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(app.scrappy.player.tv.Ui.BG))
    val root = FrameLayout(this)
    setContentView(root)
    host = try { NativeHost(this, root).also { it.start() } } catch (e: Throwable) {
      android.util.Log.e("ScrappyNative", "start", e)
      // Something in the all-native app would not start: the hybrid app instead, so the TV still works.
      getSharedPreferences(PREFS, 0).edit().putBoolean("web_part", true).apply()
      hybrid(intent); null
    }
  }

  private fun switch(i: Intent) {
    if (i.hasExtra("web")) getSharedPreferences(PREFS, 0).edit().putBoolean("web_part", i.getBooleanExtra("web", true)).apply()
  }

  private fun hybrid(from: Intent?) {
    val i = Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    from?.extras?.let { i.putExtras(it) }
    startActivity(i)
    overridePendingTransition(0, 0)
    finish()
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    switch(intent)
    if (webOn(this)) hybrid(intent)
  }

  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    val h = host ?: return super.dispatchKeyEvent(event)
    // The on-screen keyboard's box has the focus (search, sign-in): it takes the keys itself.
    if (currentFocus is EditText) return super.dispatchKeyEvent(event)
    // Back goes back ONE step per press: a held Back, or a remote that resends it while held, does nothing more.
    if (event.keyCode == KeyEvent.KEYCODE_BACK) {
      if (event.action == KeyEvent.ACTION_DOWN) {
        if (event.repeatCount > 0) return true
        if (event.eventTime - backUpAt < 250) return true
        backArmed = true
      } else if (event.action == KeyEvent.ACTION_UP) {
        if (!backArmed) return true
        backArmed = false; backUpAt = event.eventTime
      }
    }
    // Asked before the key goes in: a Back that closes the player has closed it by the time key() returns.
    val playerHad = h.backOnDown()
    if (h.key(event)) {
      // The player acts on the press itself; its release must not go back a screen as well
      // (it landed on the grid instead of the film page).
      if (event.keyCode == KeyEvent.KEYCODE_BACK && event.action == KeyEvent.ACTION_DOWN && playerHad) { backArmed = false; backUpAt = event.eventTime }
      return true
    }
    // Back that nothing on screen used: step back a screen, or leave the app from Home.
    if (event.keyCode == KeyEvent.KEYCODE_BACK) { if (event.action == KeyEvent.ACTION_UP) h.back(); return true }
    return super.dispatchKeyEvent(event)
  }

  override fun onTrimMemory(level: Int) {
    super.onTrimMemory(level)
    host?.trim(level)
  }

  // Out of sight for a few minutes with no video: close completely, so Scrappy takes nothing from the
  // TV while you use other apps (Jayden). Opening it again comes back to the same screen without
  // asking who's watching (NativeHost.start). A paused video keeps it open.
  private val closeQuietly = Runnable { host?.let { h -> if (!h.playing) { h.closingQuietly(); finishAndRemoveTask(); Net.main.postDelayed({ Runtime.getRuntime().exit(0) }, 500) } } }
  override fun onStart() { super.onStart(); Net.main.removeCallbacks(closeQuietly) }
  override fun onStop() {
    super.onStop(); host?.stopped()
    if (host != null && !isChangingConfigurations) { Net.main.removeCallbacks(closeQuietly); Net.main.postDelayed(closeQuietly, CLOSE_AFTER) }
  }
  override fun onDestroy() { host?.destroy(); host = null; super.onDestroy() }
}
