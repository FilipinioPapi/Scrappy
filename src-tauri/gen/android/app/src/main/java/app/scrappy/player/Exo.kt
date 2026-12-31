package app.scrappy.player

import android.app.Activity
import android.graphics.Color
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.ViewGroup
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.analytics.AnalyticsListener
import androidx.media3.exoplayer.mediacodec.MediaCodecSelector
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.CaptionStyleCompat
import androidx.media3.ui.PlayerView
import io.github.peerless2012.ass.media.AssHandlerConfig
import io.github.peerless2012.ass.media.kt.buildWithAssSupport
import io.github.peerless2012.ass.media.type.AssRenderType
import org.json.JSONArray
import org.json.JSONObject

/**
 * The TV's own video player (Android Media3 / ExoPlayer): a plain class, used on the main thread
 * only. It takes a few simple commands (open, control) and tells its state when asked. The app's
 * own player logic drives it directly; the web side reaches the same one through ExoPlugin.
 * The video sits behind everything else on screen.
 */
@OptIn(UnstableApi::class)
class Exo private constructor(private val activity: Activity) {
  companion object {
    /** The player now on screen, for Scrappy Native's own controls (main thread only). */
    @JvmStatic var current: ExoPlayer? = null; private set
    private var one: Exo? = null
    /** The one player of this app run. */
    @JvmStatic fun of(activity: Activity): Exo = one?.takeIf { it.activity === activity } ?: Exo(activity).also { one?.release(); one = it }
  }
  private val main = Handler(Looper.getMainLooper())
  /** The web page's view, when there is one: the video goes in behind it. */
  var webView: WebView? = null
  private var player: ExoPlayer? = null
  private var view: PlayerView? = null

  private var loadSeq = 0
  private var readySeq = 0
  private var ended = false
  private var error: String? = null
  private var muted = false
  private var volume = 100f
  // Getting going again by itself after a hiccup (network drop, the TV's decoder stumbling).
  private var retries = 0
  private var kicks = 0
  private var goodTicks = 0
  private var lastPos = -1L
  private var stuckSince = 0L
  private var watching = false
  private var lastItem: MediaItem? = null
  private var videoDecoder = ""
  private var audioDecoder = ""
  private var dropped = 0
  private val watchdog = object : Runnable {
    override fun run() {
      try { checkStuck() } catch (e: Exception) { }
      // Nothing loaded: stop looking until the next video (a TV sitting on another app pays nothing).
      if (player?.currentMediaItem == null) { watching = false; return }
      main.postDelayed(this, 2000)
    }
  }

  private fun stateName(s: Int) = when (s) {
    Player.STATE_IDLE -> "idle"
    Player.STATE_BUFFERING -> "loading"
    Player.STATE_READY -> "ready"
    Player.STATE_ENDED -> "ended"
    else -> "?"
  }

  /** How the player is right now, for "Player details". */
  private fun describe(p: ExoPlayer) {
    val v = p.videoFormat
    val a = p.audioFormat
    val uri = p.currentMediaItem?.localConfiguration?.uri?.toString() ?: ""
    val how = if (uri.contains(".m3u8")) "converted by Emby (HLS)" else if (uri.contains("Static=true")) "direct from the file" else "other"
    PlayerLog.live = listOf(
      "State: ${stateName(p.playbackState)}  wants to play: ${p.playWhenReady}  playing: ${p.isPlaying}  loading data: ${p.isLoading}  held back: ${p.playbackSuppressionReason}",
      "At ${p.currentPosition / 1000}s, loaded up to ${p.bufferedPosition / 1000}s of ${if (p.duration == C.TIME_UNSET) "?" else (p.duration / 1000).toString()}s",
      "Stream: $how",
      "Picture: ${v?.sampleMimeType ?: "-"} ${v?.width ?: 0}x${v?.height ?: 0} ${v?.codecs ?: ""}  decoder: $videoDecoder  dropped frames: $dropped",
      "Sound: ${a?.sampleMimeType ?: "-"} ${a?.channelCount ?: 0}ch  decoder: ${audioDecoder.ifEmpty { "passed to the TV" }}",
      "Recoveries: retries $retries, nudges $kicks" + (error?.let { "  ERROR: $it" } ?: "")
    ).joinToString("\n")
  }

  /** Let go of a player completely (its decoders too). */
  private fun drop(p: ExoPlayer) {
    val v = view
    player = null
    view = null
    if (current === p) current = null
    try { p.release() } catch (e: Exception) { }
    if (v != null) { v.player = null; (v.parent as? ViewGroup)?.removeView(v) }
    PlayerLog.add("player thrown away")
  }

  /** Meant to be playing but the picture has not moved: nudge it, then reload it at the same spot. */
  private fun checkStuck() {
    val p = player ?: return
    val pos = p.currentPosition
    val st = p.playbackState
    describe(p)
    if (p.currentMediaItem == null || !p.playWhenReady || error != null) { stuckSince = 0L; return }
    val now = SystemClock.elapsedRealtime()
    val moving = (st == Player.STATE_READY && pos != lastPos) || st == Player.STATE_ENDED
    lastPos = pos
    if (moving) {
      stuckSince = 0L
      // A minute of steady playing: the earlier trouble is over.
      if (++goodTicks > 30) { retries = 0; kicks = 0 }
      return
    }
    goodTicks = 0
    if (stuckSince == 0L) { stuckSince = now; return }
    // "Ready" and told to play, yet the clock stands still: the sound output has jammed (the
    // picture waits for the sound). Nudging does nothing for that, so after 5 seconds the film
    // goes straight onto a brand new player.
    val jammed = st == Player.STATE_READY && readySeq == loadSeq
    if (jammed && now - stuckSince >= 5_000 && kicks < 3) {
      stuckSince = now
      kicks = maxOf(kicks, 1) + 1
      PlayerLog.add("SOUND JAM (ready but not moving at ${pos / 1000}s): new player, try ${kicks - 1}")
      val item = lastItem
      if (item != null) {
        plainSound = true
        drop(p)
        val np = ensure()
        np.setMediaItem(item, pos)
        np.prepare()
        np.playWhenReady = true
        view?.visibility = android.view.View.VISIBLE
      }
      return
    }
    if (now - stuckSince < 15_000) return
    stuckSince = now
    kicks++
    PlayerLog.add("STUCK 15s (state ${stateName(st)}, at ${pos / 1000}s): step $kicks")
    when {
      st == Player.STATE_IDLE -> p.prepare()
      // (A film that never got going at all is loaded again straight away.)
      kicks == 1 && readySeq == loadSeq -> p.seekTo(pos)
      kicks == 2 -> { p.stop(); p.prepare() }
      // Still nothing: throw the player away and start the film again on a brand new one.
      kicks == 3 -> {
        val item = lastItem
        if (item == null) { p.stop(); p.prepare() } else {
          drop(p)
          val np = ensure()
          np.setMediaItem(item, pos)
          np.prepare()
          np.playWhenReady = true
          view?.visibility = android.view.View.VISIBLE
        }
      }
      // Nothing helped: say so and leave the player, so it is never a dead end. Resume picks it up.
      else -> error = "Playback stopped responding. Choose Resume to carry on from the same spot."
    }
  }
  // mpv-style track numbers (1, 2, 3… per type) -> where the track lives in Media3.
  private val trackMap = HashMap<String, Pair<Int, Int>>()

  // Set once the sound has jammed: from then on Dolby/DTS is decoded in the app, not sent untouched.
  private var plainSound = false
  // The viewer's choice (Settings): send Dolby/DTS untouched to a soundbar. Off unless asked for:
  // on this TV, skipping while sound goes out untouched is what jams its sound system.
  private val passthrough get() = PlayerLog.passthrough
  private var builtPlain = true
  // Set per video by open(): decode this one in software (see the codec choice in ensure()).
  @Volatile private var softVideo = false
  private val ffmpegSound by lazy { androidx.media3.decoder.ffmpeg.FfmpegLibrary.isAvailable() }
  private val CHIP_SOUND = setOf(
    MimeTypes.AUDIO_AC3, MimeTypes.AUDIO_E_AC3, MimeTypes.AUDIO_E_AC3_JOC, MimeTypes.AUDIO_AC4,
    MimeTypes.AUDIO_DTS, MimeTypes.AUDIO_DTS_HD, MimeTypes.AUDIO_DTS_EXPRESS, MimeTypes.AUDIO_TRUEHD
  )

  private fun ensure(): ExoPlayer {
    player?.let { return it }
    // The TV's decoders are driven the plain, older way. The newer way (on by default from
    // Android 12) can leave a TV chip's decoder stuck after a jump in the film.
    // Sound, in order of preference:
    // 1. A soundbar or receiver that understands Dolby or DTS gets it untouched (surround, Atmos).
    // 2. Otherwise Scrappy decodes Dolby, DTS and TrueHD itself (FFmpeg) and sends plain sound.
    // The TV chip's own Dolby/DTS decoder is never used: the TV's log showed it stuck
    // ("outputThreadLoop: Maybe stuck") with the TV's whole sound system jammed behind it.
    // After a sound jam (plainSound), nothing is sent untouched for the rest of the session.
    val plain = plainSound || !passthrough
    builtPlain = plain
    val renderers = object : DefaultRenderersFactory(activity) {
      // Plain subtitles (SRT, VTT, PGS...) are drawn for the film's time minus the chosen delay.
      override fun buildTextRenderers(context: android.content.Context, output: androidx.media3.exoplayer.text.TextOutput, outputLooper: android.os.Looper, extensionRendererMode: Int, out: java.util.ArrayList<androidx.media3.exoplayer.Renderer>) {
        val mine = java.util.ArrayList<androidx.media3.exoplayer.Renderer>()
        super.buildTextRenderers(context, output, outputLooper, extensionRendererMode, mine)
        mine.forEach { r ->
          out.add(object : androidx.media3.exoplayer.ForwardingRenderer(r) {
            override fun render(positionUs: Long, elapsedRealtimeUs: Long) = super.render(positionUs - subDelayUs, elapsedRealtimeUs)
          })
        }
      }
      override fun buildAudioSink(context: android.content.Context, enableFloatOutput: Boolean, enableAudioTrackPlaybackParams: Boolean): androidx.media3.exoplayer.audio.AudioSink? {
        if (!plain) return super.buildAudioSink(context, enableFloatOutput, enableAudioTrackPlaybackParams)
        @Suppress("DEPRECATION")
        return androidx.media3.exoplayer.audio.DefaultAudioSink.Builder()
          .setAudioCapabilities(androidx.media3.exoplayer.audio.AudioCapabilities.DEFAULT_AUDIO_CAPABILITIES)
          .setEnableFloatOutput(enableFloatOutput)
          .setEnableAudioTrackPlaybackParams(enableAudioTrackPlaybackParams)
          .build()
      }
    }
      .setEnableDecoderFallback(true)
      .forceDisableMediaCodecAsynchronousQueueing()
      .setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON)
      .setMediaCodecSelector(MediaCodecSelector { mimeType, secure, tunneling ->
        val all = MediaCodecSelector.DEFAULT.getDecoderInfos(mimeType, secure, tunneling)
        // Small H.264: the app's own (software) decoder first, the TV chip's only as a fallback.
        if (mimeType == MimeTypes.VIDEO_H264 && softVideo) all.sortedBy { if (it.softwareOnly || it.name.startsWith("c2.android.") || it.name.startsWith("OMX.google.")) 0 else 1 }
        else if (!mimeType.startsWith("audio/")) all
        // No chip decoder for these: untouched to the soundbar, or decoded in the app.
        else if (ffmpegSound && mimeType in CHIP_SOUND) emptyList()
        else all.sortedBy { if (it.softwareOnly || it.name.startsWith("c2.android.") || it.name.startsWith("OMX.google.")) 0 else 1 }
      })
    PlayerLog.add(if (!plain) "sound: untouched to a soundbar when it can take it" else if (plainSound) "sound: decoded in the app (after a jam)" else "sound: decoded in the app")
    videoDecoder = ""; audioDecoder = ""; dropped = 0
    val v = PlayerView(activity)
    // Styled subtitles (ASS/SSA: fan subs, anime, signs and karaoke) are drawn by libass, the same
    // engine mpv uses on the PC, on their own layer over the picture: fonts, colours, positions
    // and moving effects as the subtitle's author made them. Drawn at no more than 720p worth of
    // pixels, on its own thread, so a busy scene of signs can't hold the picture up. Plain
    // subtitles (SRT, VTT) keep the look chosen in Settings.
    val p = try {
      ExoPlayer.Builder(activity)
        .setSeekBackIncrementMs(10_000)
        .setSeekForwardIncrementMs(30_000)
        .buildWithAssSupport(
          activity,
          AssRenderType.OVERLAY_OPEN_GL,
          AssHandlerConfig(maxRenderPixels = 1280 * 720),
          v.subtitleView,
          renderersFactory = renderers
        ).also { PlayerLog.add("styled subtitles: on") }
    } catch (e: Throwable) {
      // Never let the subtitle engine stop a film from playing.
      PlayerLog.add("styled subtitles: off (${e.javaClass.simpleName} ${e.message ?: ""})")
      ExoPlayer.Builder(activity, renderers)
        .setSeekBackIncrementMs(10_000)
        .setSeekForwardIncrementMs(30_000)
        .build()
    }
    // Jumps land on the nearest clean frame of the film: near instant on a TV chip, where an
    // exact landing can take seconds of catching up (and a few in a row jam the decoder).
    p.setSeekParameters(androidx.media3.exoplayer.SeekParameters.CLOSEST_SYNC)
    p.addListener(object : Player.Listener {
      override fun onPlaybackStateChanged(state: Int) {
        PlayerLog.add("state: ${stateName(state)} at ${p.currentPosition / 1000}s")
        if (state == Player.STATE_READY && readySeq != loadSeq) readySeq = loadSeq
        if (state == Player.STATE_ENDED) ended = true
      }
      override fun onPlayerError(e: PlaybackException) {
        PlayerLog.add("ERROR ${e.errorCodeName}: ${e.cause?.javaClass?.simpleName ?: ""} ${e.cause?.message ?: e.message ?: ""}")
        // Most errors in the middle of a film are a passing hiccup: carry on from the same spot
        // a few times before giving up. (A file the TV can't play at all fails before it is ready.)
        if (readySeq == loadSeq && retries < 3 && p.currentMediaItem != null) {
          retries++
          main.postDelayed({
            if (player === p && error == null && p.currentMediaItem != null && p.playbackState == Player.STATE_IDLE) p.prepare()
          }, 800L * retries)
          return
        }
        error = "The TV couldn't play this (${e.errorCodeName})."
      }
    })
    p.addAnalyticsListener(object : AnalyticsListener {
      override fun onVideoDecoderInitialized(eventTime: AnalyticsListener.EventTime, decoderName: String, initializedTimestampMs: Long, initializationDurationMs: Long) {
        videoDecoder = decoderName
        PlayerLog.add("picture decoder: $decoderName (${initializationDurationMs} ms)")
      }
      override fun onAudioDecoderInitialized(eventTime: AnalyticsListener.EventTime, decoderName: String, initializedTimestampMs: Long, initializationDurationMs: Long) {
        audioDecoder = decoderName
        PlayerLog.add("sound decoder: $decoderName")
      }
      override fun onDroppedVideoFrames(eventTime: AnalyticsListener.EventTime, droppedFrames: Int, elapsedMs: Long) {
        dropped += droppedFrames
      }
      override fun onVideoCodecError(eventTime: AnalyticsListener.EventTime, videoCodecError: Exception) {
        PlayerLog.add("picture decoder error: ${videoCodecError.message ?: videoCodecError.toString()}")
      }
      override fun onAudioSinkError(eventTime: AnalyticsListener.EventTime, audioSinkError: Exception) {
        PlayerLog.add("sound output error: ${audioSinkError.message ?: audioSinkError.toString()}")
      }
    })
    v.useController = false
    v.setShutterBackgroundColor(Color.BLACK)
    // Pure black around the picture, so the bars of a wide film melt into the TV's frame.
    v.setBackgroundColor(Color.BLACK)
    v.setKeepContentOnPlayerReset(false)
    v.isFocusable = false
    v.isFocusableInTouchMode = false
    v.subtitleView?.setStyle(
      CaptionStyleCompat(Color.WHITE, Color.TRANSPARENT, Color.TRANSPARENT, CaptionStyleCompat.EDGE_TYPE_OUTLINE, Color.BLACK, null)
    )
    v.player = p
    // Some fan releases (One Pace) carry a line in their styled subtitles that only shows on
    // players without full styling support: "Your media player does not support the subtitle
    // format...". The TV's player shows the dialogue fine, so that notice is dropped. Added after
    // the view's own listener, so this one has the last word on what is shown.
    p.addListener(object : Player.Listener {
      override fun onCues(cueGroup: androidx.media3.common.text.CueGroup) {
        val keep = cueGroup.cues.filter { c ->
          val t = c.text?.toString() ?: ""
          !(t.contains("media player does not support", true) || t.contains("recommended video players", true))
        }
        if (keep.size != cueGroup.cues.size) v.subtitleView?.setCues(keep)
      }
    })
    // Put the video behind the web page.
    val wv = webView
    val parent = (wv?.parent as? ViewGroup) ?: activity.findViewById<ViewGroup>(android.R.id.content)
    parent.addView(v, 0, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    wv?.setBackgroundColor(Color.TRANSPARENT)
    player = p
    view = v
    current = p
    if (!watching) { watching = true; main.postDelayed(watchdog, 2000) }
    return p
  }

  /** Start a video. `subs`: subtitle files that go in with it, each {url, title, lang}. Returns its number. */
  fun open(url: String, start: Double, subs: JSONArray?, small: Boolean = false): Int {
    run {
      // The sound choice may have changed in Settings since the player was built, and a decoder
      // already running would be kept for the next video, so switching decoder kind needs a fresh one.
      player?.let { if (builtPlain != (plainSound || !passthrough) || softVideo != small) drop(it) }
      softVideo = small
      val p = ensure()
      if (!watching) { watching = true; main.postDelayed(watchdog, 2000) }
      val configs = ArrayList<MediaItem.SubtitleConfiguration>()
      if (subs != null) {
        for (i in 0 until subs.length()) {
          val s = subs.getJSONObject(i)
          val su = s.optString("url")
          val mime = when {
            su.contains(".vtt", true) -> MimeTypes.TEXT_VTT
            su.contains(".ass", true) || su.contains(".ssa", true) -> MimeTypes.TEXT_SSA
            else -> MimeTypes.APPLICATION_SUBRIP
          }
          configs.add(
            MediaItem.SubtitleConfiguration.Builder(Uri.parse(su))
              .setMimeType(mime)
              .setLanguage(s.optString("lang").ifEmpty { null })
              .setLabel(s.optString("title").ifEmpty { null })
              .setId("ext$i")
              .build()
          )
        }
      }
      val item = MediaItem.Builder().setUri(url).setSubtitleConfigurations(configs).build()
      lastItem = item
      PlayerLog.add("OPEN at ${start.toInt()}s, ${configs.size} subtitle files, " + (if (url.contains(".m3u8")) "converted by Emby" else "direct"))
      loadSeq++
      ended = false
      error = null
      retries = 0; kicks = 0; goodTicks = 0; stuckSince = 0L; lastPos = -1L
      trackMap.clear()
      // Start with no text track picked; Scrappy picks subtitles itself.
      p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
        .clearOverrides()
        .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
        .setPreferredTextLanguage(null)
        .setSelectUndeterminedTextLanguage(false)
        .build()
      p.setMediaItem(item, (start * 1000).toLong())
      p.prepare()
      p.playWhenReady = true
      view?.visibility = android.view.View.VISIBLE
    }
    return loadSeq
  }

  fun control(what: String, a: JSONObject = JSONObject()) {
    run {
      val p = player ?: return
      when (what) {
        "pause" -> { p.playWhenReady = !a.optBoolean("on", true); wake(p) }
        "toggle" -> { p.playWhenReady = !p.playWhenReady; wake(p) }
        "seek" -> {
          val t = a.optDouble("value", 0.0)
          val target = if (a.optBoolean("relative", false)) p.currentPosition + (t * 1000).toLong() else (t * 1000).toLong()
          PlayerLog.add("jump to ${target / 1000}s (from ${p.currentPosition / 1000}s)")
          p.seekTo(target.coerceAtLeast(0))
          wake(p)
        }
        "subDelay" -> {
          subDelayUs = (a.optDouble("value", 0.0) * 1_000_000).toLong()
          PlayerLog.add("subtitle timing: ${a.optDouble("value", 0.0)} s")
        }
        "speed" -> p.playbackParameters = PlaybackParameters(a.optDouble("value", 1.0).toFloat())
        "volume" -> { volume = a.optDouble("value", 100.0).toFloat(); p.volume = if (muted) 0f else (volume / 100f).coerceIn(0f, 1f) }
        "mute" -> { muted = a.optBoolean("on", false); p.volume = if (muted) 0f else (volume / 100f).coerceIn(0f, 1f) }
        "aspect" -> view?.resizeMode = when (a.optString("value")) {
          "fill" -> AspectRatioFrameLayout.RESIZE_MODE_ZOOM
          "stretch" -> AspectRatioFrameLayout.RESIZE_MODE_FILL
          else -> AspectRatioFrameLayout.RESIZE_MODE_FIT
        }
        "subScale" -> view?.subtitleView?.setFractionalTextSize(0.0533f * a.optDouble("value", 1.0).toFloat())
        // Plain subtitles move up out of the way while the control bar is showing (100 = normal spot).
        "subPos" -> {
          val raw = a.optDouble("value", 100.0)
          val pad = (0.08 + (100.0 - (if (raw.isNaN()) 100.0 else raw)) / 100.0).coerceIn(0.08, 0.35).toFloat()
          PlayerLog.add("subtitles moved: asked $raw, padding $pad, view ${view?.subtitleView?.width}x${view?.subtitleView?.height}")
          view?.subtitleView?.setBottomPaddingFraction(pad)
          // Styled subtitles are drawn on their own layer: that whole layer slides up by the same amount.
          view?.subtitleView?.let { sv ->
            for (i in 0 until sv.childCount) {
              val c = sv.getChildAt(i)
              if (c is io.github.peerless2012.ass.media.widget.AssSubtitleView) c.translationY = -(pad - 0.08f) * sv.height
            }
          }
        }
        "track" -> selectTrack(p, a.optString("type"), a.optString("id"))
        // Subtitles downloaded while the video plays: the TV player only takes subtitle files with the
        // video, so the same video is given again with the new file added, from the same spot, and the
        // new subtitles are turned on as soon as they show up.
        "addSub" -> {
          val cur = lastItem ?: p.currentMediaItem ?: return
          val su = a.optString("url")
          val mime = when {
            su.contains(".vtt", true) -> MimeTypes.TEXT_VTT
            su.contains(".ass", true) || su.contains(".ssa", true) -> MimeTypes.TEXT_SSA
            else -> MimeTypes.APPLICATION_SUBRIP
          }
          val id = "extadd" + (++addedSubs)
          val configs = ArrayList(cur.localConfiguration?.subtitleConfigurations ?: emptyList())
          configs.add(MediaItem.SubtitleConfiguration.Builder(Uri.parse(su)).setMimeType(mime)
            .setLanguage(a.optString("lang").ifEmpty { null }).setLabel(a.optString("title").ifEmpty { null }).setId(id).build())
          val item = cur.buildUpon().setSubtitleConfigurations(configs).build()
          lastItem = item
          val at = p.currentPosition
          val play = p.playWhenReady
          PlayerLog.add("ADD SUBTITLES at ${at / 1000}s: now ${configs.size} subtitle files")
          pendingSub = id
          p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().clearOverridesOfType(C.TRACK_TYPE_TEXT).setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false).build()
          p.setMediaItem(item, at)
          p.prepare()
          p.playWhenReady = play
        }
        "stop" -> {
          p.stop()
          p.clearMediaItems()
          view?.visibility = android.view.View.GONE
        }
        // "Reload video": throw the TV's player away, so the next film starts on a brand new one.
        "reset" -> drop(p)
      }
    }
  }

  /** Asked to play while the player has dropped its file (after an error): load it again there. */
  private fun wake(p: ExoPlayer) {
    if (p.playWhenReady && p.playbackState == Player.STATE_IDLE && p.currentMediaItem != null && error == null) p.prepare()
  }

  private fun selectTrack(p: ExoPlayer, type: String, id: String) {
    val cType = if (type == "audio") C.TRACK_TYPE_AUDIO else C.TRACK_TYPE_TEXT
    val b = p.trackSelectionParameters.buildUpon().clearOverridesOfType(cType)
    if (id == "auto") {
      // Back to the TV player's own pick (a new video starts fresh).
      b.setTrackTypeDisabled(cType, false)
    } else if (id == "no" || id.isEmpty()) {
      if (cType == C.TRACK_TYPE_TEXT) b.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
    } else {
      val loc = trackMap["$type:$id"] ?: return
      val group = p.currentTracks.groups.getOrNull(loc.first) ?: return
      b.setTrackTypeDisabled(cType, false)
      b.addOverride(TrackSelectionOverride(group.mediaTrackGroup, loc.second))
    }
    p.trackSelectionParameters = b.build()
  }

  fun state(): JSONObject {
    run {
      val o = JSONObject()
      val p = player
      o.put("seq", loadSeq)
      o.put("ready", readySeq)
      o.put("ended", ended)
      // Nothing loaded: whoever asks every 250 ms can ask far less often.
      o.put("idle", player?.currentMediaItem == null)
      if (error != null) o.put("error", error)
      if (p == null) return o
      val dur = p.duration
      o.put("pos", p.currentPosition / 1000.0)
      o.put("dur", if (dur == C.TIME_UNSET) 0.0 else dur / 1000.0)
      o.put("cached", p.bufferedPosition / 1000.0)
      o.put("paused", !p.playWhenReady)
      o.put("buffering", p.playbackState == Player.STATE_BUFFERING)
      o.put("speed", p.playbackParameters.speed.toDouble())
      o.put("volume", volume.toDouble())
      o.put("mute", muted)
      o.put("video", p.videoSize.width > 0)
      o.put("tracks", tracks(p.currentTracks))
      return o
    }
  }

  private var addedSubs = 0
  /** Subtitle timing (approved mock "Subtitle timing"), in microseconds: + shows the words later. */
  @Volatile private var subDelayUs = 0L
  /** A just-added subtitle file to turn on once the player lists it. */
  private var pendingSub: String? = null

  private fun tracks(t: Tracks): JSONArray {
    val out = JSONArray()
    trackMap.clear()
    pendingSub?.let { want ->
      val p = player
      t.groups.forEach { g ->
        if (g.type != C.TRACK_TYPE_TEXT || p == null) return@forEach
        for (ti in 0 until g.length) if (g.getTrackFormat(ti).id?.contains(want) == true) {
          pendingSub = null
          PlayerLog.add("new subtitles turned on")
          p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().clearOverridesOfType(C.TRACK_TYPE_TEXT)
            .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false).addOverride(TrackSelectionOverride(g.mediaTrackGroup, ti)).build()
          return@let
        }
      }
    }
    val counters = HashMap<String, Int>()
    t.groups.forEachIndexed { gi, g ->
      val type = when (g.type) {
        C.TRACK_TYPE_AUDIO -> "audio"
        C.TRACK_TYPE_TEXT -> "sub"
        C.TRACK_TYPE_VIDEO -> "video"
        else -> return@forEachIndexed
      }
      for (ti in 0 until g.length) {
        if (!g.isTrackSupported(ti, true) && type != "sub") continue
        val f = g.getTrackFormat(ti)
        val n = (counters[type] ?: 0) + 1
        counters[type] = n
        trackMap["$type:$n"] = Pair(gi, ti)
        val o = JSONObject()
        val ext = f.id?.contains("ext") == true
        o.put("id", n)
        o.put("type", type)
        o.put("selected", g.isTrackSelected(ti))
        f.language?.let { o.put("lang", it) }
        f.label?.let { o.put("title", it) }
        o.put("external", ext)
        o.put("default", (f.selectionFlags and C.SELECTION_FLAG_DEFAULT) != 0)
        o.put("forced", (f.selectionFlags and C.SELECTION_FLAG_FORCED) != 0)
        // Subtitles reach the player already unpacked ("x-media3-cues"); their real kind is in `codecs`.
        val kind = if (f.sampleMimeType == MimeTypes.APPLICATION_MEDIA3_CUES) (f.codecs ?: "") else (f.sampleMimeType ?: f.codecs ?: "")
        val codec = when (val c = kind.substringAfter('/').lowercase()) {
          "x-subrip" -> "srt"; "x-ssa" -> "ass"; "vtt" -> "webvtt"; "x-media3-cues" -> ""
          // Sound: the names people know, not the container's.
          "mp4a-latm" -> "aac"; "true-hd" -> "truehd"; "vnd.dts" -> "dts"; "vnd.dts.hd" -> "dts-hd"; "mpeg" -> "mp3"; "raw" -> "pcm"
          else -> c
        }
        o.put("codec", codec)
        if (f.channelCount > 0) o.put("demux-channel-count", f.channelCount)
        // The stream's number inside the file, counted from 0 like Emby does.
        if (!ext) f.id?.substringAfterLast(':')?.toIntOrNull()?.let { o.put("ff-index", it - 1) }
        out.put(o)
      }
    }
    return out
  }

  /** What this TV can play by itself, so Emby only converts what it must. */
  fun caps(): JSONObject {
    val o = JSONObject()
    val list = android.media.MediaCodecList(android.media.MediaCodecList.REGULAR_CODECS)
    val types = HashSet<String>()
    for (info in list.codecInfos) if (!info.isEncoder) info.supportedTypes.forEach { types.add(it.lowercase()) }
    val video = JSONArray()
    // Never "mpeg4" (MPEG-4 Part 2: Xvid/DivX). TVs list a decoder for it, but Android only
    // promises the basic version; the TCL's chip turns DivX-era tricks (quarter-pixel motion,
    // global motion, packed B-frames) into smeared colour blocks (Family Ties, Dec 2026).
    // Emby converts these to H.264 instead, which is cheap for old SD shows.
    mapOf(
      "h264" to "video/avc", "hevc" to "video/hevc", "vp9" to "video/x-vnd.on2.vp9", "av1" to "video/av01",
      "mpeg2video" to "video/mpeg2", "vp8" to "video/x-vnd.on2.vp8"
    ).forEach { (name, mime) -> if (types.contains(mime)) video.put(name) }
    val audio = JSONArray()
    // Media3 decodes these itself on any TV.
    listOf("aac", "mp3", "flac", "opus", "vorbis", "pcm_s16le", "pcm_s24le", "alac").forEach { audio.put(it) }
    val caps = androidx.media3.exoplayer.audio.AudioCapabilities.getCapabilities(
      activity, androidx.media3.common.AudioAttributes.DEFAULT, null
    )
    fun can(mime: String, enc: Int) = types.contains(mime) || caps.supportsEncoding(enc)
    if (androidx.media3.decoder.ffmpeg.FfmpegLibrary.isAvailable()) {
      // Decoded inside the app, so they play on any TV without the server converting them.
      listOf("ac3", "eac3", "dts", "dtshd", "truehd").forEach { audio.put(it) }
    } else {
      if (can("audio/ac3", C.ENCODING_AC3)) audio.put("ac3")
      if (can("audio/eac3", C.ENCODING_E_AC3)) audio.put("eac3")
      if (can("audio/vnd.dts", C.ENCODING_DTS)) audio.put("dts")
      if (caps.supportsEncoding(C.ENCODING_DTS_HD)) audio.put("dtshd")
      if (can("audio/true-hd", C.ENCODING_DOLBY_TRUEHD)) audio.put("truehd")
    }
    o.put("video", video)
    o.put("audio", audio)
    return o
  }

  /** The app went to the background with no video loaded: let go of the TV's decoders and the
   *  player's memory now; the next video builds a new player (as "Reload video" already does). */
  fun releaseIfIdle() {
    val p = player ?: return
    if (p.currentMediaItem != null) return
    main.removeCallbacks(watchdog); watching = false
    drop(p)
  }

  fun release() {
    main.removeCallbacks(watchdog)
    watching = false
    player?.let { drop(it) }
  }
}
