package com.oneui.dialer

import android.telecom.Call
import android.telecom.CallAudioState
import android.telecom.InCallService
import android.telecom.VideoProfile

object CallManager {
    var currentCall: Call? = null
        private set

    var inCallService: InCallService? = null

    private val listeners = mutableSetOf<(Call?, Int) -> Unit>()

    private val callback = object : Call.Callback() {
        override fun onStateChanged(call: Call, state: Int) {
            notifyListeners(call, state)
        }
    }

    fun registerListener(listener: (Call?, Int) -> Unit) {
        listeners.add(listener)
        currentCall?.let { listener(it, it.state) }
    }

    fun unregisterListener(listener: (Call?, Int) -> Unit) {
        listeners.remove(listener)
    }

    fun setCall(call: Call?) {
        currentCall?.unregisterCallback(callback)
        currentCall = call
        call?.registerCallback(callback)
        notifyListeners(call, call?.state ?: Call.STATE_DISCONNECTED)
    }

    fun clearCall(call: Call) {
        if (currentCall == call) {
            call.unregisterCallback(callback)
            currentCall = null
            notifyListeners(null, Call.STATE_DISCONNECTED)
        }
    }

    fun answer() {
        currentCall?.answer(VideoProfile.STATE_AUDIO_ONLY)
    }

    fun disconnect() {
        val call = currentCall ?: return
        if (call.state == Call.STATE_RINGING) {
            call.reject(false, null)
        } else {
            call.disconnect()
        }
    }

    fun toggleHold() {
        val call = currentCall ?: return
        if (call.state == Call.STATE_HOLDING) {
            call.unhold()
        } else {
            call.hold()
        }
    }

    fun setMuted(muted: Boolean) {
        inCallService?.setMuted(muted)
    }

    fun setSpeaker(enabled: Boolean) {
        val route = if (enabled) CallAudioState.ROUTE_SPEAKER else CallAudioState.ROUTE_EARPIECE
        inCallService?.setAudioRoute(route)
    }

    fun sendDtmf(digit: Char) {
        currentCall?.playDtmfTone(digit)
        currentCall?.stopDtmfTone()
    }

    private fun notifyListeners(call: Call?, state: Int) {
        listeners.forEach { it(call, state) }
    }
}
