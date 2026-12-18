package com.myjpg.app.auth

import androidx.activity.ComponentActivity
import com.google.firebase.FirebaseException
import com.google.firebase.FirebaseNetworkException
import com.google.firebase.FirebaseTooManyRequestsException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.PhoneAuthCredential
import com.google.firebase.auth.PhoneAuthOptions
import com.google.firebase.auth.PhoneAuthProvider
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/** Firebase owns SMS delivery and credentials. No SMS permissions or OTP logging. */
class PhoneAuthManager(
    private val activity: ComponentActivity,
    private val emit: (JSONObject) -> Unit
) {
    private val auth = FirebaseAuth.getInstance()
    private var requestId = ""
    private var verificationId: String? = null
    private var resendToken: PhoneAuthProvider.ForceResendingToken? = null
    private var phone = ""
    private var lastSentAt = 0L
    private var sentAt = 0L
    private var attempts = 0
    private var verifying = false
    private var completed = false

    private fun event(id: String, type: String, field: String? = null, value: String? = null) {
        if (id != requestId || activity.isDestroyed) return
        val payload = JSONObject().put("requestId", id).put("type", type)
        if (field != null) payload.put(field, value)
        emit(payload)
    }
    private fun error(id: String, exception: Exception) {
        val code = when (exception) {
            is FirebaseTooManyRequestsException -> "auth/too-many-requests"
            is FirebaseNetworkException -> "auth/network-request-failed"
            is FirebaseAuthException -> when (exception.errorCode) {
                "ERROR_INVALID_VERIFICATION_CODE" -> "auth/invalid-verification-code"
                "ERROR_SESSION_EXPIRED", "ERROR_CODE_EXPIRED", "ERROR_INVALID_VERIFICATION_ID" -> "auth/session-expired"
                "ERROR_QUOTA_EXCEEDED" -> "auth/quota-exceeded"
                "ERROR_INVALID_PHONE_NUMBER" -> "auth/invalid-phone-number"
                else -> "auth/invalid-app-credential"
            }
            else -> "auth/invalid-app-credential"
        }
        event(id, "error", "code", code)
    }
    fun send(number: String, id: String) {
        if (!Regex("^\\+91[6-9]\\d{9}$").matches(number) || id.length > 64) return
        requestId = id
        if (System.currentTimeMillis() - lastSentAt < 60_000) {
            event(id, "error", "code", "auth/too-many-requests")
            return
        }
        lastSentAt = System.currentTimeMillis()
        verificationId = null
        attempts = 0
        verifying = false
        completed = false
        val previousToken = if (number == phone) resendToken else null
        phone = number
        val callbacks = object : PhoneAuthProvider.OnVerificationStateChangedCallbacks() {
            override fun onVerificationCompleted(credential: PhoneAuthCredential) {
                if (id == requestId) complete(credential, id)
            }
            override fun onVerificationFailed(exception: FirebaseException) {
                error(id, exception)
            }
            override fun onCodeSent(value: String, token: PhoneAuthProvider.ForceResendingToken) {
                if (id != requestId) return
                verificationId = value
                resendToken = token
                sentAt = System.currentTimeMillis()
                event(id, "codeSent")
            }
            override fun onCodeAutoRetrievalTimeOut(value: String) {
                // Auto retrieval timing out does not invalidate manual entry.
            }
        }
        val options = PhoneAuthOptions.newBuilder(auth)
            .setPhoneNumber(number)
            .setTimeout(60L, TimeUnit.SECONDS)
            .setActivity(activity)
            .setCallbacks(callbacks)
        previousToken?.let { options.setForceResendingToken(it) }
        try { PhoneAuthProvider.verifyPhoneNumber(options.build()) }
        catch (exception: Exception) { error(id, exception) }
    }
    fun verify(code: String, id: String) {
        if (id != requestId || verifying || completed) return
        if (attempts >= 5) { event(id, "error", "code", "auth/too-many-requests"); return }
        val value = verificationId
        if (value == null || System.currentTimeMillis() - sentAt > 300_000) {
            event(id, "error", "code", "auth/session-expired"); return
        }
        if (!Regex("^\\d{6}$").matches(code)) { event(id, "error", "code", "auth/invalid-verification-code"); return }
        attempts++
        complete(PhoneAuthProvider.getCredential(value, code), id)
    }
    private fun complete(credential: PhoneAuthCredential, id: String) {
        if (verifying || completed) return
        verifying = true
        auth.signInWithCredential(credential).addOnCompleteListener { task ->
            if (id != requestId) return@addOnCompleteListener
            if (!task.isSuccessful) {
                verifying = false
                error(id, task.exception ?: Exception())
                return@addOnCompleteListener
            }
            task.result.user?.getIdToken(true)?.addOnCompleteListener { tokenTask ->
                verifying = false
                if (id != requestId) return@addOnCompleteListener
                val token = if (tokenTask.isSuccessful) tokenTask.result?.token else null
                if (tokenTask.isSuccessful && token != null) {
                    completed = true
                    verificationId = null
                    event(id, "verified", "token", token)
                } else error(id, tokenTask.exception ?: Exception())
            }
        }
    }
    fun cancel() {
        requestId = ""
        verificationId = null
        resendToken = null
        auth.signOut()
    }
}
