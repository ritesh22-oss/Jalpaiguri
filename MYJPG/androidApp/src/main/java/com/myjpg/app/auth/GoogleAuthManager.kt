package com.myjpg.app.auth

import android.content.Context
import android.util.Log
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import androidx.credentials.exceptions.GetCredentialUnsupportedException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInClient
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.auth.FirebaseAuth

class GoogleAuthManager(private val context: Context) {

    private val credentialManager = CredentialManager.create(context)
    private val auth: FirebaseAuth = FirebaseAuth.getInstance()

    /**
     * Signals MainActivity to launch the legacy Play Services Google Sign-In intent
     * when Credential Manager reports no eligible credentials or unsupported provider.
     */
    class LegacyFallbackRequiredException(val reason: String, cause: Throwable? = null) :
        Exception(reason, cause)

    companion object {
        private const val TAG = "MYJPG_GoogleAuth"
        // Web OAuth client generated for this Firebase project (client_type: 3 in google-services.json).
        const val WEB_CLIENT_ID = "705043772769-j0dvjet1fffgmk55c7kv15deokh7ro03.apps.googleusercontent.com"
        const val NO_ACCOUNT_USER_MESSAGE =
            "No Google account is available on this device. Add a Google account in Settings and try again."
        const val CANCELLED_USER_MESSAGE = "Sign-In cancelled by user"
    }

    private fun extractGoogleIdToken(resultCredential: androidx.credentials.Credential): Result<String> {
        return when {
            resultCredential is CustomCredential &&
                resultCredential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL -> {
                val googleIdTokenCredential = GoogleIdTokenCredential.createFrom(resultCredential.data)
                Log.d(TAG, "Successfully received Google ID token via Credential Manager")
                Result.success(googleIdTokenCredential.idToken)
            }
            resultCredential is GoogleIdTokenCredential -> {
                Log.d(TAG, "Successfully received direct GoogleIdTokenCredential")
                Result.success(resultCredential.idToken)
            }
            else -> {
                Log.e(TAG, "Received unexpected credential type: ${resultCredential.type}")
                Result.failure(Exception("Unsupported credential type returned from Google. Please retry."))
            }
        }
    }

    fun buildLegacySignInClient(webClientId: String = WEB_CLIENT_ID): GoogleSignInClient {
        val gso = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestIdToken(webClientId)
            .requestEmail()
            .build()
        return GoogleSignIn.getClient(context, gso)
    }

    /**
     * Executes Native Google Sign-In using Android Credential Manager API with explicit fallback:
     * 1. Primary: GetSignInWithGoogleOption (recommended for explicit "Sign in with Google" buttons;
     *    avoids One Tap cooldowns and authorized-account filtering).
     * 2. Secondary: GetGoogleIdOption with setFilterByAuthorizedAccounts(false).
     * 3. Tertiary: Signals LegacyFallbackRequiredException so MainActivity can launch Play Services
     *    GoogleSignInClient intent (handles older OEM skins / Credential Manager provider quirks).
     */
    suspend fun signInWithGoogle(webClientId: String = WEB_CLIENT_ID): Result<String> {
        Log.d(TAG, "Initiating Credential Manager Google Sign-In (GetSignInWithGoogleOption)...")
        try {
            val signInWithGoogleOption = GetSignInWithGoogleOption.Builder(webClientId)
                .build()
            val request = GetCredentialRequest.Builder()
                .addCredentialOption(signInWithGoogleOption)
                .build()
            val result = credentialManager.getCredential(request = request, context = context)
            return extractGoogleIdToken(result.credential)
        } catch (e: GetCredentialCancellationException) {
            Log.w(TAG, "User cancelled GetSignInWithGoogleOption prompt")
            return Result.failure(Exception(CANCELLED_USER_MESSAGE))
        } catch (e: NoCredentialException) {
            Log.w(TAG, "GetSignInWithGoogleOption returned NoCredentialException; trying GetGoogleIdOption fallback")
        } catch (e: GetCredentialUnsupportedException) {
            Log.w(TAG, "Credential Manager unsupported (${e.javaClass.simpleName}); falling back to legacy GoogleSignIn")
            return Result.failure(LegacyFallbackRequiredException("credential_manager_unsupported", e))
        } catch (e: GetCredentialProviderConfigurationException) {
            Log.w(TAG, "Credential Manager provider missing (${e.javaClass.simpleName}); falling back to legacy GoogleSignIn")
            return Result.failure(LegacyFallbackRequiredException("provider_configuration_missing", e))
        } catch (e: GetCredentialException) {
            Log.e(TAG, "Credential Manager error (${e.type}): ${e.message}", e)
            return Result.failure(Exception("Google Sign-In could not complete. Please retry."))
        } catch (e: Exception) {
            Log.e(TAG, "Unexpected Google Auth error (${e.javaClass.simpleName}): ${e.message}", e)
            return Result.failure(Exception("Google Sign-In could not complete. Please retry."))
        }

        // Secondary fallback: GetGoogleIdOption showing all eligible device Google accounts
        return try {
            Log.d(TAG, "Retrying with GetGoogleIdOption (filterByAuthorizedAccounts=false)...")
            val googleIdOption = GetGoogleIdOption.Builder()
                .setFilterByAuthorizedAccounts(false)
                .setServerClientId(webClientId)
                .setAutoSelectEnabled(false)
                .build()
            val request = GetCredentialRequest.Builder()
                .addCredentialOption(googleIdOption)
                .build()
            val result = credentialManager.getCredential(request = request, context = context)
            extractGoogleIdToken(result.credential)
        } catch (e: GetCredentialCancellationException) {
            Log.w(TAG, "User cancelled GetGoogleIdOption fallback prompt")
            Result.failure(Exception(CANCELLED_USER_MESSAGE))
        } catch (e: NoCredentialException) {
            Log.w(TAG, "GetGoogleIdOption also threw NoCredentialException; requesting legacy GoogleSignIn fallback")
            Result.failure(LegacyFallbackRequiredException("no_credential_exception", e))
        } catch (e: GetCredentialUnsupportedException) {
            Result.failure(LegacyFallbackRequiredException("credential_manager_unsupported", e))
        } catch (e: GetCredentialProviderConfigurationException) {
            Result.failure(LegacyFallbackRequiredException("provider_configuration_missing", e))
        } catch (e: GetCredentialException) {
            Log.e(TAG, "Fallback Credential Manager error (${e.type}): ${e.message}", e)
            Result.failure(Exception("Google Sign-In could not complete. Please retry."))
        } catch (e: Exception) {
            Log.e(TAG, "Fallback Google Auth failed (${e.javaClass.simpleName}): ${e.message}", e)
            Result.failure(Exception("Google Sign-In could not complete. Please retry."))
        }
    }

    /**
     * Signs out from Firebase Authentication.
     */
    fun signOut() {
        auth.signOut()
        Log.d(TAG, "User signed out from Firebase")
    }

    /**
     * Returns current Firebase User or null if signed out.
     */
    fun getCurrentUser() = auth.currentUser
}
