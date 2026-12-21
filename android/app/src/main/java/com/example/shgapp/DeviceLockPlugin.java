package com.example.shgapp;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import androidx.activity.result.ActivityResult;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.concurrent.Executor;

/**
 * Native Android Device Lock plugin (Google Pay / UPI style).
 * Supports Fingerprint, Face Unlock, PIN, Pattern, and Lockscreen Password
 * via AndroidX BiometricPrompt with automatic KeyguardManager fallback on older APIs.
 */
@CapacitorPlugin(name = "DeviceLock")
public class DeviceLockPlugin extends Plugin {

    private static final int AUTHENTICATORS =
            BiometricManager.Authenticators.BIOMETRIC_STRONG
                    | BiometricManager.Authenticators.BIOMETRIC_WEAK
                    | BiometricManager.Authenticators.DEVICE_CREDENTIAL;

    @PluginMethod
    public void isAvailable(PluginCall call) {
        Context ctx = getContext();
        KeyguardManager km = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
        boolean hasDeviceSecure = km != null && km.isDeviceSecure();

        boolean biometricReady = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            BiometricManager bm = BiometricManager.from(ctx);
            biometricReady = bm.canAuthenticate(AUTHENTICATORS) == BiometricManager.BIOMETRIC_SUCCESS;
        } else {
            BiometricManager bm = BiometricManager.from(ctx);
            biometricReady = bm.canAuthenticate(
                    BiometricManager.Authenticators.BIOMETRIC_WEAK
            ) == BiometricManager.BIOMETRIC_SUCCESS;
        }

        JSObject ret = new JSObject();
        ret.put("available", biometricReady || hasDeviceSecure);
        ret.put("hasDeviceLock", hasDeviceSecure);
        ret.put("hasBiometric", biometricReady);
        call.resolve(ret);
    }

    @PluginMethod
    public void authenticate(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            resolveFailure(call, "no_activity", "Activity unavailable");
            return;
        }

        String title = call.getString("title", "Unlock SHG App");
        String subtitle = call.getString("subtitle", "Verify your identity to continue");
        String description = call.getString(
                "description",
                "Use fingerprint, face unlock, PIN, pattern, or device password"
        );

        KeyguardManager km = (KeyguardManager) activity.getSystemService(Context.KEYGUARD_SERVICE);
        boolean hasDeviceSecure = km != null && km.isDeviceSecure();

        BiometricManager bm = BiometricManager.from(activity);
        int canAuthR = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? bm.canAuthenticate(AUTHENTICATORS)
                : bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK);

        if (!hasDeviceSecure && canAuthR != BiometricManager.BIOMETRIC_SUCCESS) {
            resolveFailure(call, "no_device_lock", "No screen lock configured on this device");
            return;
        }

        // Android 11+ (API 30+): native BiometricPrompt with BIOMETRIC | DEVICE_CREDENTIAL
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && activity instanceof FragmentActivity) {
            activity.runOnUiThread(() -> showBiometricPrompt(
                    (FragmentActivity) activity,
                    call,
                    title,
                    subtitle,
                    description,
                    true
            ));
            return;
        }

        // Android 7–10 (API 24–29): BiometricPrompt with setDeviceCredentialAllowed when possible
        if (activity instanceof FragmentActivity && canAuthR == BiometricManager.BIOMETRIC_SUCCESS) {
            activity.runOnUiThread(() -> showBiometricPrompt(
                    (FragmentActivity) activity,
                    call,
                    title,
                    subtitle,
                    description,
                    false
            ));
            return;
        }

        // Fallback: system PIN / Pattern / Password confirm screen
        if (km != null && hasDeviceSecure) {
            Intent intent = km.createConfirmDeviceCredentialIntent(title, subtitle);
            if (intent != null) {
                startActivityForResult(call, intent, "handleCredentialResult");
                return;
            }
        }

        resolveFailure(call, "unavailable", "Device authentication unavailable");
    }

    @SuppressWarnings("deprecation")
    private void showBiometricPrompt(
            FragmentActivity activity,
            PluginCall call,
            String title,
            String subtitle,
            String description,
            boolean isApi30OrHigher
    ) {
        Executor executor = ContextCompat.getMainExecutor(activity);
        BiometricPrompt biometricPrompt = new BiometricPrompt(
                activity,
                executor,
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                        super.onAuthenticationSucceeded(result);
                        JSObject ret = new JSObject();
                        ret.put("success", true);
                        call.resolve(ret);
                    }

                    @Override
                    public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                        super.onAuthenticationError(errorCode, errString);
                        String reason = (errorCode == BiometricPrompt.ERROR_USER_CANCELED
                                || errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON
                                || errorCode == BiometricPrompt.ERROR_CANCELED)
                                ? "cancelled"
                                : (errorCode == BiometricPrompt.ERROR_NO_DEVICE_CREDENTIAL)
                                ? "no_device_lock"
                                : "error";
                        resolveFailure(call, reason, errString.toString());
                    }

                    @Override
                    public void onAuthenticationFailed() {
                        super.onAuthenticationFailed();
                        // User can retry inside the system dialog; do not resolve yet.
                    }
                }
        );

        BiometricPrompt.PromptInfo.Builder builder = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setSubtitle(subtitle)
                .setDescription(description)
                .setConfirmationRequired(false);

        if (isApi30OrHigher) {
            builder.setAllowedAuthenticators(AUTHENTICATORS);
        } else {
            builder.setDeviceCredentialAllowed(true);
        }

        try {
            biometricPrompt.authenticate(builder.build());
        } catch (Exception ex) {
            resolveFailure(call, "error", ex.getMessage() != null ? ex.getMessage() : "Authentication failed");
        }
    }

    @ActivityCallback
    private void handleCredentialResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() == Activity.RESULT_OK) {
            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        } else {
            resolveFailure(call, "cancelled", "Authentication cancelled");
        }
    }

    private void resolveFailure(PluginCall call, String reason, String message) {
        JSObject ret = new JSObject();
        ret.put("success", false);
        ret.put("reason", reason);
        ret.put("message", message);
        call.resolve(ret);
    }
}

